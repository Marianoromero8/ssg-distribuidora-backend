export enum Role {
  ADMIN = 'ADMIN',
  EMPLOYEE = 'EMPLOYEE',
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
