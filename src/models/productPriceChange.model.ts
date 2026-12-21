import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';
import { ProductPriceField } from '../shared/types/enums';

interface ProductPriceChangeAttributes {
  id: string;
  productId: string;
  field: ProductPriceField;
  oldValue: number | null; // null = no tenía valor (alta del producto o costo sin cargar)
  newValue: number | null; // null = se borró el valor (solo posible en el costo)
  userId: string | null;
  createdAt?: Date;
}

interface ProductPriceChangeCreationAttributes extends Optional<
  ProductPriceChangeAttributes,
  'id' | 'oldValue' | 'newValue' | 'userId'
> {}

// Bitácora inmutable de cambios de precio (solo se inserta): quién cambió qué
// precio de qué producto, cuándo, y de cuánto a cuánto.
export class ProductPriceChange
  extends Model<ProductPriceChangeAttributes, ProductPriceChangeCreationAttributes>
  implements ProductPriceChangeAttributes
{
  declare id: string;
  declare productId: string;
  declare field: ProductPriceField;
  declare oldValue: number | null;
  declare newValue: number | null;
  declare userId: string | null;
  declare createdAt: Date;
}

ProductPriceChange.init(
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
    field: {
      type: DataTypes.ENUM(...Object.values(ProductPriceField)),
      allowNull: false,
    },
    oldValue: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    newValue: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'product_price_changes',
    modelName: 'ProductPriceChange',
    updatedAt: false,
    indexes: [{ fields: ['product_id', 'created_at'] }],
  }
);
