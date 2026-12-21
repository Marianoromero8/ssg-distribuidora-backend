import { Op, Transaction, WhereOptions, fn, col } from 'sequelize';
import { sequelize } from '../config/database';
import { Barrio } from '../models/barrio.model';
import { Customer } from '../models/customer.model';
import { Product } from '../models/product.model';
import { SalesOrder, SalesOrderCreationAttributes } from '../models/salesOrder.model';
import { SalesOrderItem, SalesOrderItemCreationAttributes } from '../models/salesOrderItem.model';
import { User } from '../models/user.model';
import { Zone } from '../models/zone.model';
import { SalesOrderStatus } from '../shared/types/enums';
import { PaginationOptions } from '../shared/utils/pagination';

const USER_ATTRS = ['id', 'name', 'lastname'];
const CUSTOMER_INCLUDE = {
  model: Customer,
  as: 'customer',
  attributes: ['id', 'customerNumber', 'businessName', 'address', 'phone', 'priceList', 'barrioId'],
  include: [
    {
      model: Barrio,
      as: 'barrio',
      attributes: ['id', 'name', 'zoneId'],
      include: [{ model: Zone, as: 'zone', attributes: ['id', 'zoneName'] }],
    },
  ],
};
const LIST_INCLUDE = [CUSTOMER_INCLUDE, { model: User, as: 'seller', attributes: USER_ATTRS }];
const DETAIL_INCLUDE = [
  ...LIST_INCLUDE,
  { model: User, as: 'createdBy', attributes: USER_ATTRS },
  { model: User, as: 'updatedBy', attributes: USER_ATTRS },
  { model: User, as: 'cancelledBy', attributes: USER_ATTRS },
  { model: SalesOrderItem, as: 'items' },
];

export interface SalesOrderFilters {
  deliveryDate?: string;
  dateFrom?: string;
  dateTo?: string;
  sellerId?: string;
  customerId?: string;
  status?: SalesOrderStatus;
  search?: string;
}

function buildWhere(filters: SalesOrderFilters): WhereOptions {
  const where: WhereOptions = {};
  if (filters.deliveryDate) Object.assign(where, { deliveryDate: filters.deliveryDate });
  else if (filters.dateFrom || filters.dateTo) {
    const range: Record<symbol, string> = {};
    if (filters.dateFrom) range[Op.gte] = filters.dateFrom;
    if (filters.dateTo) range[Op.lte] = filters.dateTo;
    Object.assign(where, { deliveryDate: range });
  }
  if (filters.sellerId) Object.assign(where, { sellerId: filters.sellerId });
  if (filters.customerId) Object.assign(where, { customerId: filters.customerId });
  if (filters.status) Object.assign(where, { status: filters.status });
  if (filters.search) {
    const q = filters.search.trim();
    const or: WhereOptions[] = [{ '$customer.business_name$': { [Op.iLike]: `%${q}%` } }];
    if (/^\d{1,9}$/.test(q)) {
      or.push({ orderNumber: Number(q) });
      or.push({ '$customer.customer_number$': Number(q) });
    }
    Object.assign(where, { [Op.or]: or });
  }
  return where;
}

export class SalesOrderRepository {
  /**
   * Igual que pf_orders: el N° de pedido sale de una secuencia nativa de
   * Postgres (nextval es atómico, seguro con altas simultáneas).
   */
  async bootstrapOrderNumberSequence(): Promise<void> {
    await sequelize.query(`CREATE SEQUENCE IF NOT EXISTS sales_orders_order_number_seq;`);
    await sequelize.query(
      `ALTER SEQUENCE sales_orders_order_number_seq OWNED BY sales_orders.order_number;`
    );
    await sequelize.query(
      `ALTER TABLE sales_orders ALTER COLUMN order_number SET DEFAULT nextval('sales_orders_order_number_seq');`
    );
    await sequelize.query(
      `UPDATE sales_orders SET order_number = nextval('sales_orders_order_number_seq') WHERE order_number IS NULL;`
    );
    await sequelize.query(`ALTER TABLE sales_orders ALTER COLUMN order_number SET NOT NULL;`);
  }

  /**
   * Próximo N° de pedido, pedido explícitamente a la secuencia. No se confía en
   * el DEFAULT de la columna: sync({ alter }) lo quita en cada arranque y recién
   * bootstrapOrderNumberSequence() lo repone, así que un reinicio a mitad de
   * camino dejaba pedidos sin número.
   */
  async nextOrderNumber(t: Transaction): Promise<number> {
    const [[row]] = (await sequelize.query(`SELECT nextval('sales_orders_order_number_seq') AS n`, {
      transaction: t,
    })) as [{ n: string }[], unknown];
    return Number(row.n);
  }

  findAll(filters: SalesOrderFilters, pagination: PaginationOptions) {
    return SalesOrder.findAndCountAll({
      where: buildWhere(filters),
      include: LIST_INCLUDE,
      order: [
        ['deliveryDate', 'DESC'],
        ['orderNumber', 'DESC'],
      ],
      limit: pagination.limit,
      offset: pagination.offset,
      // Sin subQuery: el filtro por nombre/N° de cliente va sobre el include.
      subQuery: false,
    });
  }

  /** Cantidad de pedidos y total por vendedor (para las pestañas de /pedidos). */
  async summaryBySeller(filters: SalesOrderFilters) {
    const rows = (await SalesOrder.findAll({
      where: buildWhere({ ...filters, search: undefined }),
      attributes: [
        'sellerId',
        [fn('COUNT', col('SalesOrder.id')), 'count'],
        [fn('COALESCE', fn('SUM', col('total')), 0), 'total'],
      ],
      include: [{ model: User, as: 'seller', attributes: USER_ATTRS }],
      group: ['SalesOrder.seller_id', 'seller.id'],
      raw: true,
      nest: true,
    })) as unknown as {
      sellerId: string;
      count: string;
      total: string;
      seller: { id: string; name: string; lastname: string };
    }[];
    return rows.map((r) => ({
      sellerId: r.sellerId,
      seller: r.seller,
      count: Number(r.count),
      total: Number(r.total),
    }));
  }

  findById(id: string, t?: Transaction) {
    return SalesOrder.findByPk(id, {
      include: DETAIL_INCLUDE,
      order: [[{ model: SalesOrderItem, as: 'items' }, 'productName', 'ASC']],
      transaction: t,
    });
  }

  /** Lockea la fila del pedido (sin includes: FOR UPDATE no admite outer joins). */
  findByIdForUpdate(id: string, t: Transaction) {
    return SalesOrder.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
  }

  findItems(orderId: string, t: Transaction) {
    return SalesOrderItem.findAll({ where: { orderId }, transaction: t });
  }

  /** Productos con los datos necesarios para tomar precio (sin lock: el stock lo lockea StockService). */
  findProducts(ids: string[], t: Transaction) {
    return Product.findAll({
      where: { id: ids },
      attributes: [
        'id',
        'productName',
        'priceGastronomicos',
        'priceMercados',
        'available',
        'isWeighable',
        'avgWeightKg',
      ],
      transaction: t,
    });
  }

  create(data: SalesOrderCreationAttributes & { id: string }, t: Transaction) {
    return SalesOrder.create(data, { transaction: t });
  }

  update(id: string, data: Partial<SalesOrderCreationAttributes>, t: Transaction) {
    return SalesOrder.update(data, { where: { id }, transaction: t });
  }

  createItems(items: SalesOrderItemCreationAttributes[], t: Transaction) {
    return SalesOrderItem.bulkCreate(items, { transaction: t });
  }

  updateItem(id: string, data: Partial<SalesOrderItemCreationAttributes>, t: Transaction) {
    return SalesOrderItem.update(data, { where: { id }, transaction: t });
  }

  /** Renglones pedidos con su pedido (para cargar pesos). */
  findItemsByIds(ids: string[], t: Transaction) {
    return SalesOrderItem.findAll({ where: { id: ids }, transaction: t });
  }

  /** Lockea varios pedidos en orden de id (evita deadlocks entre cargas simultáneas). */
  lockOrders(ids: string[], t: Transaction) {
    return SalesOrder.findAll({
      where: { id: ids },
      order: [['id', 'ASC']],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
  }

  /**
   * Renglones pesables de los pedidos de un día de reparto (sin cancelados):
   * la planilla de pesables y la pantalla de carga de pesos.
   */
  findWeighableLines(deliveryDate: string) {
    return SalesOrderItem.findAll({
      where: { isWeighable: true },
      include: [
        {
          model: SalesOrder,
          as: 'order',
          required: true,
          where: { deliveryDate, status: { [Op.ne]: SalesOrderStatus.CANCELLED } },
          attributes: ['id', 'orderNumber', 'status', 'deliveryDate', 'sellerId'],
          include: [
            {
              model: Customer,
              as: 'customer',
              attributes: ['id', 'customerNumber', 'businessName', 'contactName', 'address'],
            },
            { model: User, as: 'seller', attributes: USER_ATTRS },
          ],
        },
        { model: User, as: 'weighedBy', attributes: USER_ATTRS },
      ],
      order: [
        [
          { model: SalesOrder, as: 'order' },
          { model: Customer, as: 'customer' },
          'customerNumber',
          'ASC',
        ],
        [{ model: SalesOrder, as: 'order' }, 'orderNumber', 'ASC'],
        ['productName', 'ASC'],
      ],
    });
  }

  deleteItems(ids: string[], t: Transaction) {
    if (ids.length === 0) return Promise.resolve(0);
    return SalesOrderItem.destroy({ where: { id: ids }, transaction: t });
  }
}
