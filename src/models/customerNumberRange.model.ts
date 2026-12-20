import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

interface CustomerNumberRangeAttributes {
  id: string;
  sellerId: string;
  rangeStart: number;
  rangeEnd: number;
  createdAt?: Date;
  updatedAt?: Date;
}

type CustomerNumberRangeCreationAttributes = Optional<CustomerNumberRangeAttributes, 'id'>;

// Rango de números de cliente reservado a un vendedor (ej. José 200–399).
// Un vendedor puede tener varios rangos; los rangos no se superponen.
export class CustomerNumberRange
  extends Model<CustomerNumberRangeAttributes, CustomerNumberRangeCreationAttributes>
  implements CustomerNumberRangeAttributes
{
  declare id: string;
  declare sellerId: string;
  declare rangeStart: number;
  declare rangeEnd: number;
  declare createdAt: Date;
  declare updatedAt: Date;
}

CustomerNumberRange.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    sellerId: { type: DataTypes.UUID, allowNull: false },
    rangeStart: { type: DataTypes.INTEGER, allowNull: false },
    rangeEnd: { type: DataTypes.INTEGER, allowNull: false },
  },
  {
    sequelize,
    tableName: 'customer_number_ranges',
    modelName: 'CustomerNumberRange',
  }
);
