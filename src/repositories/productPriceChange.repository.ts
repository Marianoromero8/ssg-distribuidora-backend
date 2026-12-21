import { Transaction } from 'sequelize';
import { ProductPriceChange } from '../models/productPriceChange.model';
import { User } from '../models/user.model';
import { ProductPriceField } from '../shared/types/enums';

export interface NewProductPriceChange {
  productId: string;
  field: ProductPriceField;
  oldValue: number | null;
  newValue: number | null;
  userId: string | null;
}

export class ProductPriceChangeRepository {
  createMany(rows: NewProductPriceChange[], t: Transaction) {
    return ProductPriceChange.bulkCreate(rows, { transaction: t });
  }

  findByProduct(productId: string) {
    return ProductPriceChange.findAll({
      where: { productId },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'lastname'] }],
      order: [['createdAt', 'DESC']],
    });
  }
}
