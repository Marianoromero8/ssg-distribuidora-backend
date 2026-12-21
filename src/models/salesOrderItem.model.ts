import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

interface SalesOrderItemAttributes {
  id: string;
  orderId: string;
  productId: string;
  // Copia del nombre al momento del pedido (el pedido no cambia si después se
  // renombra el producto).
  productName: string;
  quantity: number;
  // Precio de lista del cliente al cargar el producto: queda congelado aunque
  // el precio cambie después.
  unitPrice: number;
  // Descuento manual del renglón, 0 a 100 (%).
  discountPercent: number;
  // unitPrice × quantity − descuento, redondeado a centavos.
  lineTotal: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export type SalesOrderItemCreationAttributes = Optional<SalesOrderItemAttributes, 'id'>;

export class SalesOrderItem
  extends Model<SalesOrderItemAttributes, SalesOrderItemCreationAttributes>
  implements SalesOrderItemAttributes
{
  declare id: string;
  declare orderId: string;
  declare productId: string;
  declare productName: string;
  declare quantity: number;
  declare unitPrice: number;
  declare discountPercent: number;
  declare lineTotal: number;
  declare createdAt: Date;
  declare updatedAt: Date;
}

SalesOrderItem.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    orderId: { type: DataTypes.UUID, allowNull: false },
    productId: { type: DataTypes.UUID, allowNull: false },
    productName: { type: DataTypes.STRING(255), allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    unitPrice: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    discountPercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
    lineTotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
  },
  {
    sequelize,
    tableName: 'sales_order_items',
    modelName: 'SalesOrderItem',
    indexes: [
      { name: 'sales_order_items_order_id_idx', fields: ['order_id'] },
      {
        name: 'sales_order_items_order_product_unique',
        unique: true,
        fields: ['order_id', 'product_id'],
      },
    ],
  }
);
