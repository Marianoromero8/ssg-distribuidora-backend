import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';
import { StockMovementType } from '../shared/types/enums';

interface StockMovementAttributes {
  id: string;
  productId: string;
  type: StockMovementType;
  quantity: number; // con signo: negativo descuenta, positivo suma
  stockBefore: number;
  stockAfter: number;
  note: string | null;
  referenceType: string | null; // ej. 'SALES_ORDER', 'PF_ORDER', 'SUPPLIER_INTAKE'
  referenceId: string | null;
  userId: string | null;
  createdAt?: Date;
}

interface StockMovementCreationAttributes extends Optional<
  StockMovementAttributes,
  'id' | 'note' | 'referenceType' | 'referenceId' | 'userId'
> {}

// Registro inmutable (solo se inserta, nunca se edita ni se borra): es la
// auditoría de todo cambio de products.stock.
export class StockMovement
  extends Model<StockMovementAttributes, StockMovementCreationAttributes>
  implements StockMovementAttributes
{
  declare id: string;
  declare productId: string;
  declare type: StockMovementType;
  declare quantity: number;
  declare stockBefore: number;
  declare stockAfter: number;
  declare note: string | null;
  declare referenceType: string | null;
  declare referenceId: string | null;
  declare userId: string | null;
  declare createdAt: Date;
}

StockMovement.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    productId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    type: {
      type: DataTypes.ENUM(...Object.values(StockMovementType)),
      allowNull: false,
    },
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    stockBefore: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    stockAfter: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    note: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    referenceType: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    referenceId: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'stock_movements',
    modelName: 'StockMovement',
    updatedAt: false,
    indexes: [
      { fields: ['product_id', 'created_at'] },
      { fields: ['reference_type', 'reference_id'] },
    ],
  }
);
