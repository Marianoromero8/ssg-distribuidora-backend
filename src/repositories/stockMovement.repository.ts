import { Op, Transaction, WhereOptions } from 'sequelize';
import { Product } from '../models/product.model';
import { StockMovement } from '../models/stockMovement.model';
import { User } from '../models/user.model';
import { StockMovementType } from '../shared/types/enums';
import { PaginationOptions } from '../shared/utils/pagination';

export interface StockMovementFilters {
  productId?: string;
  type?: StockMovementType;
  dateFrom?: Date;
  dateTo?: Date;
}

export interface NewStockMovement {
  productId: string;
  type: StockMovementType;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  note: string | null;
  referenceType: string | null;
  referenceId: string | null;
  userId: string | null;
}

export class StockMovementRepository {
  // Lock de fila (SELECT ... FOR UPDATE) siempre ordenado por id: todas las
  // transacciones que tocan stock adquieren los locks en el mismo orden, lo que
  // evita deadlocks entre pedidos concurrentes con productos en común.
  lockProducts(ids: string[], t: Transaction) {
    return Product.findAll({
      where: { id: ids },
      attributes: ['id', 'productName', 'stock'],
      order: [['id', 'ASC']],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
  }

  setProductStock(id: string, stock: number, t: Transaction) {
    return Product.update({ stock }, { where: { id }, transaction: t });
  }

  createMany(rows: NewStockMovement[], t: Transaction) {
    return StockMovement.bulkCreate(rows, { transaction: t });
  }

  findAll(filters: StockMovementFilters, pagination: PaginationOptions) {
    const where: WhereOptions = {};
    if (filters.productId) where.productId = filters.productId;
    if (filters.type) where.type = filters.type;
    if (filters.dateFrom || filters.dateTo) {
      const range: Record<symbol, Date> = {};
      if (filters.dateFrom) range[Op.gte] = filters.dateFrom;
      if (filters.dateTo) range[Op.lte] = filters.dateTo;
      where.createdAt = range;
    }

    return StockMovement.findAndCountAll({
      where,
      include: [
        { model: Product, as: 'product', attributes: ['id', 'productName'] },
        { model: User, as: 'user', attributes: ['id', 'name', 'lastname'] },
      ],
      order: [['createdAt', 'DESC']],
      limit: pagination.limit,
      offset: pagination.offset,
    });
  }
}
