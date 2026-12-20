import { Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import {
  StockMovementFilters,
  StockMovementRepository,
} from '../repositories/stockMovement.repository';
import { AppError } from '../shared/errors/AppError';
import { NotFoundError } from '../shared/errors/NotFoundError';
import { StockMovementType } from '../shared/types/enums';
import { PaginationOptions, buildPaginatedResponse } from '../shared/utils/pagination';
import { withTransactionRetry } from '../shared/utils/transactionRetry';

const repo = new StockMovementRepository();

/** Una línea de movimiento: `quantity` con signo (negativo descuenta, positivo suma). */
export interface StockLine {
  productId: string;
  quantity: number;
}

export interface StockContext {
  type: StockMovementType;
  note?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  userId?: string | null;
}

export interface StockResult {
  productId: string;
  stockBefore: number;
  stockAfter: number;
}

/**
 * Único punto de entrada para cambiar products.stock. Todo canal (pedidos de
 * vendedores, oficina, Punto Fiesta, proveedores, mermas) debe pasar por acá:
 * lockea las filas, valida que el stock no quede negativo y deja asentado cada
 * cambio en stock_movements, todo en la misma transacción.
 *
 * Si se pasa `t`, corre dentro de esa transacción (para que el movimiento se
 * confirme o se revierta junto con el pedido que lo origina). Si no, abre una
 * propia con reintento ante deadlock.
 */
export class StockService {
  async applyMovements(
    lines: StockLine[],
    ctx: StockContext,
    t?: Transaction
  ): Promise<StockResult[]> {
    const merged = new Map<string, number>();
    for (const line of lines) {
      if (!Number.isInteger(line.quantity)) {
        throw new AppError('La cantidad de stock debe ser un número entero', 400);
      }
      merged.set(line.productId, (merged.get(line.productId) ?? 0) + line.quantity);
    }
    for (const [id, qty] of merged) if (qty === 0) merged.delete(id);
    if (merged.size === 0) return [];

    const run = (tx: Transaction) => this.applyLocked(merged, ctx, tx);
    if (t) return run(t);
    return withTransactionRetry(() => sequelize.transaction(run));
  }

  /** Fija el stock de un producto en un valor absoluto (recuento de inventario). */
  async setStock(
    productId: string,
    newStock: number,
    ctx: StockContext,
    t?: Transaction
  ): Promise<StockResult> {
    if (!Number.isInteger(newStock) || newStock < 0) {
      throw new AppError('El stock debe ser un número entero mayor o igual a 0', 400);
    }
    const run = async (tx: Transaction): Promise<StockResult> => {
      const [product] = await repo.lockProducts([productId], tx);
      if (!product) throw new NotFoundError('Product');
      const delta = newStock - product.stock;
      if (delta === 0) {
        return { productId, stockBefore: product.stock, stockAfter: product.stock };
      }
      const [result] = await this.applyLocked(new Map([[productId, delta]]), ctx, tx);
      return result;
    };
    if (t) return run(t);
    return withTransactionRetry(() => sequelize.transaction(run));
  }

  async getMovements(filters: StockMovementFilters, pagination: PaginationOptions) {
    const result = await repo.findAll(filters, pagination);
    return buildPaginatedResponse(result, pagination);
  }

  private async applyLocked(
    deltas: Map<string, number>,
    ctx: StockContext,
    t: Transaction
  ): Promise<StockResult[]> {
    const ids = [...deltas.keys()];
    const products = await repo.lockProducts(ids, t);
    const byId = new Map(products.map((p) => [p.id, p]));

    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length > 0) throw new NotFoundError(`Product ${missing.join(', ')}`);

    // Validar todo antes de escribir nada: si una línea no alcanza, no se
    // toca ningún producto (además la transacción revierte igual).
    const insufficient = products.filter((p) => p.stock + deltas.get(p.id)! < 0);
    if (insufficient.length > 0) {
      const detail = insufficient
        .map((p) => `${p.productName} (disponible: ${p.stock}, pedido: ${-deltas.get(p.id)!})`)
        .join('; ');
      throw new AppError(`Sin stock suficiente: ${detail}`, 409);
    }

    const results: StockResult[] = [];
    for (const product of products) {
      const quantity = deltas.get(product.id)!;
      const stockAfter = product.stock + quantity;
      await repo.setProductStock(product.id, stockAfter, t);
      results.push({ productId: product.id, stockBefore: product.stock, stockAfter });
    }

    await repo.createMany(
      results.map((r) => ({
        productId: r.productId,
        type: ctx.type,
        quantity: r.stockAfter - r.stockBefore,
        stockBefore: r.stockBefore,
        stockAfter: r.stockAfter,
        note: ctx.note ?? null,
        referenceType: ctx.referenceType ?? null,
        referenceId: ctx.referenceId ?? null,
        userId: ctx.userId ?? null,
      })),
      t
    );

    return results;
  }
}
