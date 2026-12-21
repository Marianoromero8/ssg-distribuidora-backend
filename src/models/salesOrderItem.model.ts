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
  // unitPrice × quantity − descuento, redondeado a centavos. En un pesable:
  // unitPrice (por kg) × peso (real si ya se pesó, si no el estimado).
  lineTotal: number;
  // Pesable: copia del producto al cargar el renglón (si después el producto
  // deja de ser pesable, el pedido no cambia).
  isWeighable: boolean;
  // Peso estimado del renglón (promedio por pieza × piezas), en kg.
  estimatedWeightKg: number | null;
  // Peso real cargado después de pesar; null = todavía sin pesar.
  weightKg: number | null;
  weighedAt: Date | null;
  weighedById: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type SalesOrderItemCreationAttributes = Optional<
  SalesOrderItemAttributes,
  'id' | 'isWeighable' | 'estimatedWeightKg' | 'weightKg' | 'weighedAt' | 'weighedById'
>;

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
  declare isWeighable: boolean;
  declare estimatedWeightKg: number | null;
  declare weightKg: number | null;
  declare weighedAt: Date | null;
  declare weighedById: string | null;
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
    isWeighable: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    estimatedWeightKg: { type: DataTypes.DECIMAL(10, 3), allowNull: true },
    weightKg: { type: DataTypes.DECIMAL(10, 3), allowNull: true },
    weighedAt: { type: DataTypes.DATE, allowNull: true },
    weighedById: { type: DataTypes.UUID, allowNull: true },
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
