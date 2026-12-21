import { Brand } from '../models/brand.model';
import { Category } from '../models/category.model';
import { Product } from '../models/product.model';
import { Promotion } from '../models/promotion.model';
import { User } from '../models/user.model';
import { Zone } from '../models/zone.model';
import { Barrio } from '../models/barrio.model';
import { Customer } from '../models/customer.model';
import { CustomerNumberRange } from '../models/customerNumberRange.model';
import { UserSchedule } from '../models/userSchedule.model';
import { PFOrder } from '../models/pfOrder.model';
import { PFOrderItem } from '../models/pfOrderItem.model';
import { PFCategory } from '../models/pfCategory.model';
import { PFProduct } from '../models/pfProduct.model';
import { PFCustomer } from '../models/pfCustomer.model';
import { StockMovement } from '../models/stockMovement.model';
import { ProductPriceChange } from '../models/productPriceChange.model';
import { SalesOrder } from '../models/salesOrder.model';
import { SalesOrderItem } from '../models/salesOrderItem.model';

export function registerAssociations(): void {
  // Brand → Product
  Brand.hasMany(Product, { foreignKey: 'brandId', as: 'products' });
  Product.belongsTo(Brand, { foreignKey: 'brandId', as: 'brand' });

  // Category → Product
  Category.hasMany(Product, { foreignKey: 'categoryId', as: 'products' });
  Product.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' });

  // Category self-reference (parent → subcategories)
  Category.hasMany(Category, { foreignKey: 'parentCategoryId', as: 'subcategories' });
  Category.belongsTo(Category, { foreignKey: 'parentCategoryId', as: 'parent' });

  // Product → Promotion
  Product.hasMany(Promotion, { foreignKey: 'productId', as: 'promotions' });
  Promotion.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

  // User → UserSchedule
  User.hasMany(UserSchedule, { foreignKey: 'userId', as: 'schedules' });
  UserSchedule.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  // Zone → UserSchedule
  Zone.hasMany(UserSchedule, { foreignKey: 'zoneId', as: 'schedules' });
  UserSchedule.belongsTo(Zone, { foreignKey: 'zoneId', as: 'zone' });

  // Zone → Barrio → Customer (jerarquía territorial). constraints: false —
  // los borrados se controlan en los servicios con mensajes claros.
  Zone.hasMany(Barrio, { foreignKey: 'zoneId', as: 'barrios', constraints: false });
  Barrio.belongsTo(Zone, { foreignKey: 'zoneId', as: 'zone', constraints: false });
  Barrio.hasMany(Customer, { foreignKey: 'barrioId', as: 'customers', constraints: false });
  Customer.belongsTo(Barrio, { foreignKey: 'barrioId', as: 'barrio', constraints: false });

  // Customer → User (vendedor habitual / ADMIN que autorizó un duplicado).
  // constraints: false — no impedir el borrado de un usuario.
  Customer.belongsTo(User, { foreignKey: 'sellerId', as: 'seller', constraints: false });
  Customer.belongsTo(User, {
    foreignKey: 'duplicateAuthorizedById',
    as: 'duplicateAuthorizedBy',
    constraints: false,
  });

  // CustomerNumberRange → User (vendedor dueño del rango)
  CustomerNumberRange.belongsTo(User, { foreignKey: 'sellerId', as: 'seller', constraints: false });

  // PFCategory → PFProduct
  PFCategory.hasMany(PFProduct, { foreignKey: 'categoryId', as: 'products' });
  PFProduct.belongsTo(PFCategory, { foreignKey: 'categoryId', as: 'category' });

  // PFOrder → PFOrderItem
  PFOrder.hasMany(PFOrderItem, { foreignKey: 'orderId', as: 'items' });
  PFOrderItem.belongsTo(PFOrder, { foreignKey: 'orderId', as: 'order' });

  // PFCustomer → PFOrder
  PFCustomer.hasMany(PFOrder, { foreignKey: 'customerId', as: 'orders' });
  PFOrder.belongsTo(PFCustomer, { foreignKey: 'customerId', as: 'customer' });

  // PFOrderItem → PFProduct (constraints: false — FK is managed manually in DB)
  PFOrderItem.belongsTo(PFProduct, { foreignKey: 'productId', as: 'product', constraints: false });
  PFProduct.hasMany(PFOrderItem, { foreignKey: 'productId', as: 'orderItems', constraints: false });

  // Product / User → StockMovement (constraints: false — el registro es histórico
  // y no debe impedir el borrado definitivo de un producto o usuario)
  Product.hasMany(StockMovement, {
    foreignKey: 'productId',
    as: 'stockMovements',
    constraints: false,
  });
  StockMovement.belongsTo(Product, { foreignKey: 'productId', as: 'product', constraints: false });
  StockMovement.belongsTo(User, { foreignKey: 'userId', as: 'user', constraints: false });

  // Product / User → ProductPriceChange (bitácora de precios; mismo criterio
  // histórico que StockMovement: sin FK real)
  Product.hasMany(ProductPriceChange, {
    foreignKey: 'productId',
    as: 'priceChanges',
    constraints: false,
  });
  ProductPriceChange.belongsTo(Product, {
    foreignKey: 'productId',
    as: 'product',
    constraints: false,
  });
  ProductPriceChange.belongsTo(User, { foreignKey: 'userId', as: 'user', constraints: false });

  // SalesOrder (pedido de venta) → renglones / cliente / vendedor / usuarios.
  // constraints: false en las referencias a maestros (mismo criterio histórico:
  // el pedido no debe impedir dar de baja un producto o un usuario).
  SalesOrder.hasMany(SalesOrderItem, { foreignKey: 'orderId', as: 'items' });
  SalesOrderItem.belongsTo(SalesOrder, { foreignKey: 'orderId', as: 'order' });
  SalesOrderItem.belongsTo(Product, { foreignKey: 'productId', as: 'product', constraints: false });
  SalesOrderItem.belongsTo(User, {
    foreignKey: 'weighedById',
    as: 'weighedBy',
    constraints: false,
  });
  SalesOrder.belongsTo(Customer, { foreignKey: 'customerId', as: 'customer', constraints: false });
  Customer.hasMany(SalesOrder, { foreignKey: 'customerId', as: 'salesOrders', constraints: false });
  SalesOrder.belongsTo(User, { foreignKey: 'sellerId', as: 'seller', constraints: false });
  SalesOrder.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy', constraints: false });
  SalesOrder.belongsTo(User, { foreignKey: 'updatedById', as: 'updatedBy', constraints: false });
  SalesOrder.belongsTo(User, {
    foreignKey: 'cancelledById',
    as: 'cancelledBy',
    constraints: false,
  });
}
