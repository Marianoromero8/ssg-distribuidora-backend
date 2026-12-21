import { randomUUID } from 'crypto';
import { Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { Product } from '../models/product.model';
import { SalesOrder } from '../models/salesOrder.model';
import { SalesOrderItem } from '../models/salesOrderItem.model';
import { CustomerRepository } from '../repositories/customer.repository';
import { SalesOrderFilters, SalesOrderRepository } from '../repositories/salesOrder.repository';
import { UserRepository } from '../repositories/user.repository';
import { AppError } from '../shared/errors/AppError';
import { ForbiddenError } from '../shared/errors/ForbiddenError';
import { NotFoundError } from '../shared/errors/NotFoundError';
import { PriceList, Role, SalesOrderStatus, StockMovementType } from '../shared/types/enums';
import { argentinaToday, defaultDeliveryDate, isSunday } from '../shared/utils/argentinaDate';
import { PaginationOptions, buildPaginatedResponse } from '../shared/utils/pagination';
import { canSell } from '../shared/utils/roles';
import { withTransactionRetry } from '../shared/utils/transactionRetry';
import {
  CreateSalesOrderDto,
  SalesOrderItemDto,
  UpdateSalesOrderDto,
} from '../types/salesOrder.types';
import { Actor } from './customer.service';
import { StockLine, StockService } from './stock.service';

const repo = new SalesOrderRepository();
const customerRepo = new CustomerRepository();
const userRepo = new UserRepository();
const stockService = new StockService();

const REFERENCE_TYPE = 'SALES_ORDER';
const ORDER = 'Pedido';

// Un VENDEDOR solo ve y toca sus propios pedidos; un pedido ajeno responde 404
// (igual que los clientes ajenos: no revela que existe).
const isSellerActor = (actor: Actor) => actor.role === Role.SELLER;

// --- dinero en centavos (enteros) para no arrastrar errores de coma flotante ---
const toCents = (value: number | string) => Math.round(Number(value) * 100);
const fromCents = (cents: number) => cents / 100;
// Pesos en gramos enteros (los kg admiten hasta 3 decimales).
const toGrams = (kg: number | string) => Math.round(Number(kg) * 1000);

interface LineAmounts {
  grossCents: number;
  lineCents: number;
  /** Pesable todavía sin peso real: el importe es estimado. */
  pending: boolean;
}

/**
 * Bruto y neto de un renglón. El % se lleva en centésimas para operar en
 * enteros. En un pesable (`grams` != null) el precio es por kg: precio × gramos / 1000.
 */
function lineAmounts(
  unitPrice: number | string,
  quantity: number,
  discountPercent: number,
  grams: number | null = null
) {
  const grossCents =
    grams === null
      ? toCents(unitPrice) * quantity
      : Math.round((toCents(unitPrice) * grams) / 1000);
  const discountBasis = Math.round(discountPercent * 100); // 12.5 % → 1250
  const lineCents = grossCents - Math.round((grossCents * discountBasis) / 10_000);
  return { grossCents, lineCents };
}

interface PricedLine {
  unitPrice: number | string;
  quantity: number;
  discountPercent: number | string;
  isWeighable: boolean;
  estimatedWeightKg: number | string | null;
  weightKg: number | string | null;
}

/** Importe de un renglón: los pesables usan el peso real si ya se pesó, si no el estimado. */
function itemAmounts(item: PricedLine): LineAmounts {
  const pending = item.isWeighable && item.weightKg === null;
  const grams = item.isWeighable
    ? toGrams((pending ? item.estimatedWeightKg : item.weightKg) ?? 0)
    : null;
  return {
    ...lineAmounts(item.unitPrice, item.quantity, Number(item.discountPercent), grams),
    pending,
  };
}

function totals(lines: LineAmounts[]) {
  const subtotal = lines.reduce((s, l) => s + l.grossCents, 0);
  const total = lines.reduce((s, l) => s + l.lineCents, 0);
  return {
    subtotal: fromCents(subtotal),
    discountTotal: fromCents(subtotal - total),
    total: fromCents(total),
    weightPending: lines.some((l) => l.pending),
  };
}

/** Peso estimado de un renglón pesable nuevo: promedio por pieza × piezas, en kg. */
function estimatedWeightKg(product: Product, quantity: number): number | null {
  if (!product.isWeighable) return null;
  const avg = Number(product.avgWeightKg);
  if (!(avg > 0)) {
    throw new AppError(
      `"${product.productName}" es pesable pero no tiene cargado el peso promedio por pieza`,
      400
    );
  }
  return (toGrams(avg) * quantity) / 1000;
}

/** Precio de la lista del cliente; un producto sin precio cargado no se puede vender. */
function listPrice(product: Product, priceList: PriceList): number {
  const raw = priceList === PriceList.MERCADOS ? product.priceMercados : product.priceGastronomicos;
  const price = raw === null || raw === undefined ? 0 : Number(raw);
  if (!(price > 0)) {
    const list = priceList === PriceList.MERCADOS ? 'Mercados' : 'Gastronómicos';
    throw new AppError(`"${product.productName}" no tiene precio cargado en la lista ${list}`, 400);
  }
  return price;
}

/** Trae los productos pedidos y verifica que existan y estén habilitados. */
async function loadSellableProducts(ids: string[], t: Transaction) {
  if (ids.length === 0) return new Map<string, Product>();
  const products = await repo.findProducts(ids, t);
  const byId = new Map(products.map((p) => [p.id, p]));
  const missing = ids.filter((id) => !byId.has(id));
  if (missing.length > 0) throw new NotFoundError(`Product ${missing.join(', ')}`);
  const disabled = products.filter((p) => !p.available);
  if (disabled.length > 0) {
    throw new AppError(
      `Producto deshabilitado: ${disabled.map((p) => p.productName).join(', ')}`,
      400
    );
  }
  return byId;
}

export class SalesOrderService {
  getMeta() {
    return { today: argentinaToday(), defaultDeliveryDate: defaultDeliveryDate() };
  }

  async getAll(filters: SalesOrderFilters, pagination: PaginationOptions, actor: Actor) {
    const scoped = isSellerActor(actor) ? { ...filters, sellerId: actor.id } : filters;
    const result = await repo.findAll(scoped, pagination);
    return buildPaginatedResponse(result, pagination);
  }

  async getSummary(filters: SalesOrderFilters, actor: Actor) {
    const scoped = isSellerActor(actor) ? { ...filters, sellerId: actor.id } : filters;
    return repo.summaryBySeller(scoped);
  }

  async getById(id: string, actor: Actor) {
    const order = await repo.findById(id);
    if (!order || (isSellerActor(actor) && order.sellerId !== actor.id)) {
      throw new NotFoundError(ORDER);
    }
    return order;
  }

  async create(dto: CreateSalesOrderDto, actor: Actor) {
    const customer = await customerRepo.findRawById(dto.customerId);
    // El vendedor solo puede cargar pedidos a sus clientes.
    if (!customer || (isSellerActor(actor) && customer.sellerId !== actor.id)) {
      throw new NotFoundError('Customer');
    }
    if (!customer.isActive) throw new AppError('El cliente está dado de baja', 400);

    let sellerId: string;
    if (isSellerActor(actor)) {
      if (dto.sellerId && dto.sellerId !== actor.id) {
        throw new ForbiddenError('Solo podés cargar pedidos a tu nombre');
      }
      sellerId = actor.id;
    } else {
      sellerId = dto.sellerId ?? customer.sellerId ?? actor.id;
      await this.assertSeller(sellerId);
    }

    let deliveryDate = defaultDeliveryDate();
    if (dto.deliveryDate !== undefined) {
      if (isSellerActor(actor) && dto.deliveryDate !== deliveryDate) {
        throw new ForbiddenError('Solo la oficina puede cambiar el día de reparto');
      }
      this.assertDeliveryDate(dto.deliveryDate);
      deliveryDate = dto.deliveryDate;
    }

    const id = randomUUID();
    await withTransactionRetry(() =>
      sequelize.transaction(async (t) => {
        const products = await loadSellableProducts(
          dto.items.map((i) => i.productId),
          t
        );
        const rows = dto.items.map((i) => {
          const product = products.get(i.productId)!;
          const unitPrice = listPrice(product, customer.priceList);
          const discountPercent = i.discountPercent ?? 0;
          const estimated = estimatedWeightKg(product, i.quantity);
          return {
            dto: i,
            product,
            unitPrice,
            discountPercent,
            estimated,
            amounts: itemAmounts({
              unitPrice,
              quantity: i.quantity,
              discountPercent,
              isWeighable: product.isWeighable,
              estimatedWeightKg: estimated,
              weightKg: null,
            }),
          };
        });

        // Stock primero (lockea los productos en orden): si algo no alcanza, se
        // rechaza el pedido entero y no se escribe nada.
        await stockService.applyMovements(
          rows.map((r) => ({ productId: r.product.id, quantity: -r.dto.quantity })),
          {
            type: StockMovementType.SALE,
            note: 'Pedido de venta',
            referenceType: REFERENCE_TYPE,
            referenceId: id,
            userId: actor.id,
          },
          t
        );

        await repo.create(
          {
            id,
            orderNumber: await repo.nextOrderNumber(t),
            customerId: customer.id,
            sellerId,
            priceList: customer.priceList,
            deliveryDate,
            notes: dto.notes ?? null,
            createdById: actor.id,
            ...totals(rows.map((r) => r.amounts)),
          },
          t
        );
        await repo.createItems(
          rows.map((r) => ({
            orderId: id,
            productId: r.product.id,
            productName: r.product.productName,
            quantity: r.dto.quantity,
            unitPrice: r.unitPrice,
            discountPercent: r.discountPercent,
            lineTotal: fromCents(r.amounts.lineCents),
            isWeighable: r.product.isWeighable,
            estimatedWeightKg: r.estimated,
          })),
          t
        );
      })
    );
    return repo.findById(id);
  }

  async update(id: string, dto: UpdateSalesOrderDto, actor: Actor) {
    if (isSellerActor(actor)) {
      if (dto.sellerId !== undefined && dto.sellerId !== actor.id) {
        throw new ForbiddenError('Solo la oficina puede cambiar el vendedor del pedido');
      }
    } else if (dto.sellerId !== undefined) {
      await this.assertSeller(dto.sellerId);
    }

    await withTransactionRetry(() =>
      sequelize.transaction(async (t) => {
        const order = await this.lockEditable(id, actor, t);

        const changes: Partial<SalesOrder> = { updatedById: actor.id };
        if (dto.deliveryDate !== undefined && dto.deliveryDate !== order.deliveryDate) {
          if (isSellerActor(actor)) {
            throw new ForbiddenError('Solo la oficina puede cambiar el día de reparto');
          }
          this.assertDeliveryDate(dto.deliveryDate);
          changes.deliveryDate = dto.deliveryDate;
        }
        if (dto.sellerId !== undefined) changes.sellerId = dto.sellerId;
        if (dto.notes !== undefined) changes.notes = dto.notes;

        if (dto.items) {
          Object.assign(changes, await this.replaceItems(order, dto.items, actor, t));
        }
        await repo.update(id, changes, t);
      })
    );
    return repo.findById(id);
  }

  async cancel(id: string, reason: string | undefined, actor: Actor) {
    await withTransactionRetry(() =>
      sequelize.transaction(async (t) => {
        const order = await this.lockEditable(id, actor, t);
        const items = await repo.findItems(id, t);
        await stockService.applyMovements(
          items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          {
            type: StockMovementType.SALE_CANCEL,
            note: 'Pedido de venta cancelado',
            referenceType: REFERENCE_TYPE,
            referenceId: order.id,
            userId: actor.id,
          },
          t
        );
        await repo.update(
          id,
          {
            status: SalesOrderStatus.CANCELLED,
            cancelledAt: new Date(),
            cancelledById: actor.id,
            cancelReason: reason || null,
            updatedById: actor.id,
          },
          t
        );
      })
    );
    return repo.findById(id);
  }

  /**
   * Reemplaza los renglones del pedido. Los productos que ya estaban conservan
   * el precio congelado al cargarlos; los nuevos toman el precio de lista
   * actual. El stock se ajusta solo por la diferencia de cantidades.
   */
  private async replaceItems(
    order: SalesOrder,
    items: SalesOrderItemDto[],
    actor: Actor,
    t: Transaction
  ) {
    const current = await repo.findItems(order.id, t);
    const currentByProduct = new Map(current.map((i) => [i.productId, i]));
    const added = items.filter((i) => !currentByProduct.has(i.productId));
    const products = await loadSellableProducts(
      added.map((i) => i.productId),
      t
    );

    // Diferencias de stock: devolución de lo que se sacó o bajó, salida de lo
    // que se agregó o subió.
    const returns: StockLine[] = [];
    const takes: StockLine[] = [];
    const keep = new Set(items.map((i) => i.productId));
    for (const old of current) {
      if (!keep.has(old.productId))
        returns.push({ productId: old.productId, quantity: old.quantity });
    }
    for (const i of items) {
      const diff = i.quantity - (currentByProduct.get(i.productId)?.quantity ?? 0);
      if (diff > 0) takes.push({ productId: i.productId, quantity: -diff });
      if (diff < 0) returns.push({ productId: i.productId, quantity: -diff });
    }
    const ctx = { referenceType: REFERENCE_TYPE, referenceId: order.id, userId: actor.id };
    await stockService.applyMovements(
      returns,
      { ...ctx, type: StockMovementType.SALE_CANCEL, note: 'Pedido de venta editado' },
      t
    );
    await stockService.applyMovements(
      takes,
      { ...ctx, type: StockMovementType.SALE, note: 'Pedido de venta editado' },
      t
    );

    const amounts: LineAmounts[] = [];
    const toCreate: Parameters<typeof repo.createItems>[0] = [];
    for (const i of items) {
      const discountPercent = i.discountPercent ?? 0;
      const existing = currentByProduct.get(i.productId);
      if (existing) {
        const qtyChanged = existing.quantity !== i.quantity;
        // Pesable con otra cantidad de piezas: se re-estima con el mismo
        // promedio por pieza y hay que volver a pesarlo.
        const weightReset =
          existing.isWeighable && qtyChanged
            ? {
                estimatedWeightKg:
                  (Math.round(toGrams(existing.estimatedWeightKg ?? 0) / existing.quantity) *
                    i.quantity) /
                  1000,
                weightKg: null,
                weighedAt: null,
                weighedById: null,
              }
            : {};
        const a = itemAmounts({
          unitPrice: existing.unitPrice,
          quantity: i.quantity,
          discountPercent,
          isWeighable: existing.isWeighable,
          estimatedWeightKg: existing.estimatedWeightKg,
          weightKg: existing.weightKg,
          ...weightReset,
        });
        amounts.push(a);
        const changed =
          qtyChanged || toCents(existing.discountPercent) !== toCents(discountPercent);
        if (changed) {
          await repo.updateItem(
            existing.id,
            {
              quantity: i.quantity,
              discountPercent,
              lineTotal: fromCents(a.lineCents),
              ...weightReset,
            },
            t
          );
        }
      } else {
        const product = products.get(i.productId)!;
        const unitPrice = listPrice(product, order.priceList);
        const estimated = estimatedWeightKg(product, i.quantity);
        const a = itemAmounts({
          unitPrice,
          quantity: i.quantity,
          discountPercent,
          isWeighable: product.isWeighable,
          estimatedWeightKg: estimated,
          weightKg: null,
        });
        amounts.push(a);
        toCreate.push({
          orderId: order.id,
          productId: product.id,
          productName: product.productName,
          quantity: i.quantity,
          unitPrice,
          discountPercent,
          lineTotal: fromCents(a.lineCents),
          isWeighable: product.isWeighable,
          estimatedWeightKg: estimated,
        });
      }
    }
    await repo.deleteItems(
      current.filter((i: SalesOrderItem) => !keep.has(i.productId)).map((i) => i.id),
      t
    );
    if (toCreate.length > 0) await repo.createItems(toCreate, t);
    return totals(amounts);
  }

  /** Renglones pesables de un día de reparto (planilla de pesables / carga de pesos). */
  async getWeighables(deliveryDate: string) {
    const lines = await repo.findWeighableLines(deliveryDate);
    return lines.map((l) => {
      const order = (l as unknown as { order: SalesOrder & { customer: unknown; seller: unknown } })
        .order;
      return {
        itemId: l.id,
        orderId: order.id,
        orderNumber: order.orderNumber,
        orderStatus: order.status,
        customer: order.customer,
        seller: order.seller,
        productId: l.productId,
        productName: l.productName,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountPercent: l.discountPercent,
        estimatedWeightKg: l.estimatedWeightKg,
        weightKg: l.weightKg,
        lineTotal: l.lineTotal,
        weighedAt: l.weighedAt,
        weighedBy: (l as unknown as { weighedBy: unknown }).weighedBy ?? null,
      };
    });
  }

  /**
   * Carga (o borra, con null) el peso real de renglones pesables y recalcula
   * esos renglones y el total de sus pedidos. Solo pedidos pendientes: una vez
   * impreso, la boleta ya salió con ese peso.
   */
  async setWeights(entries: { itemId: string; weightKg: number | null }[], actor: Actor) {
    const ids = entries.map((e) => e.itemId);
    const orderNumbers = await withTransactionRetry(() =>
      sequelize.transaction(async (t) => {
        // Primero se lockean los pedidos (en orden), después se releen los renglones.
        const found = await repo.findItemsByIds(ids, t);
        const orders = await repo.lockOrders([...new Set(found.map((i) => i.orderId))], t);
        const items = await repo.findItemsByIds(ids, t);
        const byId = new Map(items.map((i) => [i.id, i]));
        const missing = ids.filter((id) => !byId.has(id));
        if (missing.length > 0) throw new NotFoundError(`Renglón ${missing.join(', ')}`);
        const notWeighable = items.filter((i) => !i.isWeighable);
        if (notWeighable.length > 0) {
          throw new AppError(
            `No es pesable: ${notWeighable.map((i) => i.productName).join(', ')}`,
            400
          );
        }
        for (const o of orders) {
          if (o.status !== SalesOrderStatus.PENDING) {
            const why =
              o.status === SalesOrderStatus.CANCELLED ? 'está cancelado' : 'ya se imprimió';
            throw new AppError(
              `El pedido #${o.orderNumber} ${why}: no se pueden cambiar sus pesos`,
              409
            );
          }
        }

        const now = new Date();
        for (const e of entries) {
          await repo.updateItem(
            e.itemId,
            {
              weightKg: e.weightKg,
              weighedAt: e.weightKg === null ? null : now,
              weighedById: e.weightKg === null ? null : actor.id,
            },
            t
          );
        }
        for (const o of orders) {
          const all = await repo.findItems(o.id, t);
          const amounts = all.map((item) => {
            const a = itemAmounts(item);
            return { item, a };
          });
          for (const { item, a } of amounts) {
            if (toCents(item.lineTotal) !== a.lineCents) {
              await repo.updateItem(item.id, { lineTotal: fromCents(a.lineCents) }, t);
            }
          }
          await repo.update(o.id, { ...totals(amounts.map((x) => x.a)), updatedById: actor.id }, t);
        }
        return orders.map((o) => o.orderNumber);
      })
    );
    return { updatedOrders: orderNumbers.sort((a, b) => a - b) };
  }

  /** Lockea el pedido y verifica que el actor lo pueda tocar y que siga editable. */
  private async lockEditable(id: string, actor: Actor, t: Transaction) {
    const order = await repo.findByIdForUpdate(id, t);
    if (!order || (isSellerActor(actor) && order.sellerId !== actor.id)) {
      throw new NotFoundError(ORDER);
    }
    if (order.status === SalesOrderStatus.CANCELLED) {
      throw new AppError('El pedido está cancelado', 409);
    }
    if (order.status === SalesOrderStatus.PRINTED) {
      throw new AppError(
        'El pedido ya se imprimió: no se puede modificar ni cancelar (hará falta una nota de crédito)',
        409
      );
    }
    return order;
  }

  private async assertSeller(sellerId: string) {
    const seller = await userRepo.findById(sellerId);
    if (!seller || !seller.isActive || !canSell(seller.role)) {
      throw new AppError('El vendedor elegido no existe, está inactivo o no es vendedor', 400);
    }
  }

  /** Reparto: desde hoy en adelante y nunca domingo. */
  private assertDeliveryDate(date: string) {
    const parsed = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      throw new AppError('Fecha de reparto inválida', 400);
    }
    if (date < argentinaToday()) {
      throw new AppError('El día de reparto no puede ser anterior a hoy', 400);
    }
    if (isSunday(date)) throw new AppError('Los domingos no se reparte', 400);
  }
}
