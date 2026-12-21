import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';
import { PriceList, SalesOrderStatus } from '../shared/types/enums';

interface SalesOrderAttributes {
  id: string;
  // N° correlativo del pedido (secuencia de Postgres, fijo una vez asignado).
  orderNumber: number;
  customerId: string;
  // Vendedor al que se le cuenta el pedido (por defecto, el habitual del cliente).
  sellerId: string;
  // Lista de precios con la que se cargó (los precios quedan congelados en los renglones).
  priceList: PriceList;
  // Día de reparto (fecha sin hora, Argentina). Por defecto: mañana; domingo → lunes.
  deliveryDate: string;
  status: SalesOrderStatus;
  // Montos en pesos: subtotal = Σ precio × cantidad; total = subtotal − descuentos.
  subtotal: number;
  discountTotal: number;
  total: number;
  // true mientras algún renglón pesable no tenga su peso real: el total es estimado.
  weightPending: boolean;
  notes: string | null;
  createdById: string;
  updatedById: string | null;
  cancelledAt: Date | null;
  cancelledById: string | null;
  cancelReason: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type SalesOrderCreationAttributes = Optional<
  SalesOrderAttributes,
  | 'orderNumber'
  | 'status'
  | 'weightPending'
  | 'notes'
  | 'updatedById'
  | 'cancelledAt'
  | 'cancelledById'
  | 'cancelReason'
>;

export class SalesOrder
  extends Model<SalesOrderAttributes, SalesOrderCreationAttributes>
  implements SalesOrderAttributes
{
  declare id: string;
  declare orderNumber: number;
  declare customerId: string;
  declare sellerId: string;
  declare priceList: PriceList;
  declare deliveryDate: string;
  declare status: SalesOrderStatus;
  declare subtotal: number;
  declare discountTotal: number;
  declare total: number;
  declare weightPending: boolean;
  declare notes: string | null;
  declare createdById: string;
  declare updatedById: string | null;
  declare cancelledAt: Date | null;
  declare cancelledById: string | null;
  declare cancelReason: string | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

SalesOrder.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    // Nullable solo para que sync({ alter }) pueda crear la columna. El número
    // lo asigna SalesOrderService con nextval() explícito (el DEFAULT y el NOT
    // NULL que pone bootstrapOrderNumberSequence() son solo una red de seguridad:
    // sync los quita en cada arranque).
    orderNumber: { type: DataTypes.INTEGER, allowNull: true },
    customerId: { type: DataTypes.UUID, allowNull: false },
    sellerId: { type: DataTypes.UUID, allowNull: false },
    priceList: { type: DataTypes.ENUM(...Object.values(PriceList)), allowNull: false },
    deliveryDate: { type: DataTypes.DATEONLY, allowNull: false },
    status: {
      type: DataTypes.ENUM(...Object.values(SalesOrderStatus)),
      allowNull: false,
      defaultValue: SalesOrderStatus.PENDING,
    },
    subtotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    discountTotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    total: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    weightPending: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    notes: { type: DataTypes.STRING(500), allowNull: true },
    createdById: { type: DataTypes.UUID, allowNull: false },
    updatedById: { type: DataTypes.UUID, allowNull: true },
    cancelledAt: { type: DataTypes.DATE, allowNull: true },
    cancelledById: { type: DataTypes.UUID, allowNull: true },
    cancelReason: { type: DataTypes.STRING(300), allowNull: true },
  },
  {
    sequelize,
    tableName: 'sales_orders',
    modelName: 'SalesOrder',
    indexes: [
      { name: 'sales_orders_order_number_unique', unique: true, fields: ['order_number'] },
      { name: 'sales_orders_delivery_date_idx', fields: ['delivery_date'] },
      { name: 'sales_orders_seller_id_idx', fields: ['seller_id'] },
      { name: 'sales_orders_customer_id_idx', fields: ['customer_id'] },
    ],
  }
);
