export enum Role {
  ADMIN = 'ADMIN',
  SELLER = 'SELLER', // vendedor (preventa)
  DRIVER = 'DRIVER', // repartidor
  CLIENT = 'CLIENT',
}

// Lista de precios asignada a cada cliente según su rubro.
export enum PriceList {
  GASTRONOMICOS = 'GASTRONOMICOS', // bares, restaurantes, rotiserías, hamburgueserías
  MERCADOS = 'MERCADOS', // despensas, autoservicios, kioscos, almacenes
}

export enum DocumentType {
  DNI = 'DNI',
  CUIT = 'CUIT',
}

export enum ContentUnit {
  GR = 'gr',
  KG = 'kg',
  ML = 'ml',
  LTS = 'lts',
  UN = 'un',
}

export enum DiscountType {
  PERCENTAGE = 'PERCENTAGE',
  FIXED = 'FIXED',
}

export enum PFOrderStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  DECLINED = 'DECLINED',
  PAID = 'PAID',
}

export enum PFDeliveryMethod {
  PICKUP = 'PICKUP',
  DELIVERY = 'DELIVERY',
}

export enum DayOfWeek {
  MONDAY = 'MONDAY',
  TUESDAY = 'TUESDAY',
  WEDNESDAY = 'WEDNESDAY',
  THURSDAY = 'THURSDAY',
  FRIDAY = 'FRIDAY',
  SATURDAY = 'SATURDAY',
  SUNDAY = 'SUNDAY',
}

// Tipos de movimiento del registro de stock (stock_movements). Cada cambio de
// products.stock queda asentado con uno de estos tipos.
export enum StockMovementType {
  INITIAL = 'INITIAL', // stock cargado al dar de alta el producto
  MANUAL_ADJUSTMENT = 'MANUAL_ADJUSTMENT', // corrección / recuento de inventario
  SHRINKAGE = 'SHRINKAGE', // merma o rotura (no es venta ni deuda de cliente)
  SUPPLIER_INTAKE = 'SUPPLIER_INTAKE', // ingreso de mercadería de proveedor
  SALE = 'SALE', // venta (pedido de vendedor, oficina o Punto Fiesta)
  SALE_CANCEL = 'SALE_CANCEL', // pedido cancelado/rechazado: vuelve el stock
  RETURN = 'RETURN', // devolución / nota de crédito
}

// Qué precio de un producto se modificó (bitácora product_price_changes).
export enum ProductPriceField {
  GASTRONOMICOS = 'GASTRONOMICOS', // lista Gastronómicos
  MERCADOS = 'MERCADOS', // lista Mercados / Almacenes
  COST = 'COST', // precio de costo (solo ADMIN)
}

// Función de una persona en la grilla semanal de zonas.
// Pedido de venta de la distribuidora (vendedor u oficina).
export enum SalesOrderStatus {
  PENDING = 'PENDING', // cargado: se puede editar o cancelar
  PRINTED = 'PRINTED', // impreso para armar: ya no se edita (feat/order-printing)
  CANCELLED = 'CANCELLED', // cancelado antes de imprimir: el stock volvió
}

export enum ScheduleRole {
  SELLER = 'SELLER', // vendedor / preventa
  DRIVER = 'DRIVER', // repartidor / entrega
}
