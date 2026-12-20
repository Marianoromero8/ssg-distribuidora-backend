import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';
import { PriceList } from '../shared/types/enums';

interface CustomerAttributes {
  id: string;
  customerNumber: number;
  businessName: string;
  contactName: string | null;
  cuit: string | null;
  dni: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  priceList: PriceList;
  creditLimit: number | null;
  sellerId: string | null;
  // Barrio (spec 4.1); la zona se deduce del barrio. Obligatorio en altas nuevas.
  barrioId: string | null;
  notes: string | null;
  isActive: boolean;
  // Versiones normalizadas (solo dígitos / minúsculas / sin signos) usadas por
  // el control anti-duplicados. Las calcula el servicio, nunca el cliente.
  cuitNorm: string | null;
  dniNorm: string | null;
  phoneNorm: string | null;
  emailNorm: string | null;
  addressNorm: string | null;
  duplicateAuthorizedById: string | null;
  duplicateAuthorizedAt: Date | null;
  // N° anterior si se renumeró al cambiar de vendedor.
  previousCustomerNumber: number | null;
  renumberedAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type CustomerCreationAttributes = Optional<
  CustomerAttributes,
  | 'id'
  | 'contactName'
  | 'cuit'
  | 'dni'
  | 'phone'
  | 'email'
  | 'address'
  | 'creditLimit'
  | 'sellerId'
  | 'barrioId'
  | 'notes'
  | 'isActive'
  | 'cuitNorm'
  | 'dniNorm'
  | 'phoneNorm'
  | 'emailNorm'
  | 'addressNorm'
  | 'duplicateAuthorizedById'
  | 'duplicateAuthorizedAt'
  | 'previousCustomerNumber'
  | 'renumberedAt'
>;

// Maestro único de clientes de la distribuidora (no confundir con
// pf_customers, que son los compradores web de Punto Fiesta).
export class Customer
  extends Model<CustomerAttributes, CustomerCreationAttributes>
  implements CustomerAttributes
{
  declare id: string;
  declare customerNumber: number;
  declare businessName: string;
  declare contactName: string | null;
  declare cuit: string | null;
  declare dni: string | null;
  declare phone: string | null;
  declare email: string | null;
  declare address: string | null;
  declare priceList: PriceList;
  declare creditLimit: number | null;
  declare sellerId: string | null;
  declare barrioId: string | null;
  declare notes: string | null;
  declare isActive: boolean;
  declare cuitNorm: string | null;
  declare dniNorm: string | null;
  declare phoneNorm: string | null;
  declare emailNorm: string | null;
  declare addressNorm: string | null;
  declare duplicateAuthorizedById: string | null;
  declare duplicateAuthorizedAt: Date | null;
  declare previousCustomerNumber: number | null;
  declare renumberedAt: Date | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

Customer.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    // N° de cliente fijo. Lo asigna CustomerService: primer número libre del
    // rango del vendedor (customer_number_ranges) o, sin vendedor/rango, el
    // primer número libre fuera de todos los rangos.
    customerNumber: { type: DataTypes.INTEGER, allowNull: false },
    businessName: { type: DataTypes.STRING(200), allowNull: false },
    contactName: { type: DataTypes.STRING(200), allowNull: true },
    cuit: { type: DataTypes.STRING(20), allowNull: true },
    dni: { type: DataTypes.STRING(20), allowNull: true },
    phone: { type: DataTypes.STRING(50), allowNull: true },
    email: { type: DataTypes.STRING(200), allowNull: true },
    address: { type: DataTypes.STRING(300), allowNull: true },
    priceList: { type: DataTypes.ENUM(...Object.values(PriceList)), allowNull: false },
    creditLimit: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
    sellerId: { type: DataTypes.UUID, allowNull: true },
    barrioId: { type: DataTypes.UUID, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    cuitNorm: { type: DataTypes.STRING(20), allowNull: true },
    dniNorm: { type: DataTypes.STRING(20), allowNull: true },
    phoneNorm: { type: DataTypes.STRING(50), allowNull: true },
    emailNorm: { type: DataTypes.STRING(200), allowNull: true },
    addressNorm: { type: DataTypes.STRING(300), allowNull: true },
    duplicateAuthorizedById: { type: DataTypes.UUID, allowNull: true },
    duplicateAuthorizedAt: { type: DataTypes.DATE, allowNull: true },
    previousCustomerNumber: { type: DataTypes.INTEGER, allowNull: true },
    renumberedAt: { type: DataTypes.DATE, allowNull: true },
  },
  {
    sequelize,
    tableName: 'customers',
    modelName: 'Customer',
    // Índices con nombre fijo (sync alter los reconoce y no los duplica).
    // CUIT y DNI son únicos a nivel base: garantiza el bloqueo estricto aun con
    // dos altas simultáneas. Postgres permite varios NULL en un índice único.
    indexes: [
      { name: 'customers_customer_number_unique', unique: true, fields: ['customer_number'] },
      { name: 'customers_cuit_norm_unique', unique: true, fields: ['cuit_norm'] },
      { name: 'customers_dni_norm_unique', unique: true, fields: ['dni_norm'] },
      { name: 'customers_phone_norm_idx', fields: ['phone_norm'] },
      { name: 'customers_email_norm_idx', fields: ['email_norm'] },
      { name: 'customers_barrio_id_idx', fields: ['barrio_id'] },
      { name: 'customers_address_norm_idx', fields: ['address_norm'] },
    ],
  }
);
