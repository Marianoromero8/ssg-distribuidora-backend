import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';
import { ContentUnit } from '../shared/types/enums';

interface ProductAttributes {
  id: string;
  productName: string;
  productImage: string | null;
  brandId: string;
  categoryId: string;
  price: number; // legado: espejo de priceGastronomicos (ver ProductService)
  priceGastronomicos: number;
  priceMercados: number;
  costPrice: number | null; // solo ADMIN, nunca se expone en endpoints públicos
  contentValue: number;
  contentUnit: ContentUnit;
  packQuantity: number;
  stock: number;
  pfStock: number;
  available: boolean;
  isFeatured: boolean;
  isPuntoFiesta: boolean;
  // Pesable: el precio de lista es por kg y en el pedido se piden piezas que
  // después se pesan. avgWeightKg (peso promedio por pieza) sirve para el total
  // estimado mientras no se cargó el peso real.
  isWeighable: boolean;
  avgWeightKg: number | null;
  createdAt?: Date;
  updatedAt?: Date;
}

interface ProductCreationAttributes
  extends Optional<
    ProductAttributes,
    | 'id'
    | 'productImage'
    | 'stock'
    | 'pfStock'
    | 'available'
    | 'isFeatured'
    | 'isPuntoFiesta'
    | 'costPrice'
    | 'isWeighable'
    | 'avgWeightKg'
  > {}

export class Product
  extends Model<ProductAttributes, ProductCreationAttributes>
  implements ProductAttributes
{
  declare id: string;
  declare productName: string;
  declare productImage: string | null;
  declare brandId: string;
  declare categoryId: string;
  declare price: number;
  declare priceGastronomicos: number;
  declare priceMercados: number;
  declare costPrice: number | null;
  declare contentValue: number;
  declare contentUnit: ContentUnit;
  declare packQuantity: number;
  declare stock: number;
  declare pfStock: number;
  declare available: boolean;
  declare isFeatured: boolean;
  declare isPuntoFiesta: boolean;
  declare isWeighable: boolean;
  declare avgWeightKg: number | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

Product.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    productName: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    productImage: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    brandId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    categoryId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    // Precios por lista. Nullable en la base solo para que sync({ alter }) pueda
    // agregar la columna a filas existentes; al arrancar se completan con el
    // precio viejo (ProductRepository.backfillPriceLists) y la validación de la
    // API no permite dejarlos vacíos.
    priceGastronomicos: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    priceMercados: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    costPrice: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
    },
    contentValue: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    contentUnit: {
      type: DataTypes.ENUM(...Object.values(ContentUnit)),
      allowNull: false,
    },
    packQuantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    stock: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    pfStock: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    available: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    isFeatured: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    isPuntoFiesta: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    isWeighable: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    avgWeightKg: {
      type: DataTypes.DECIMAL(8, 3),
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'products',
    modelName: 'Product',
  }
);
