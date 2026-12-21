import { Op, Transaction, WhereOptions } from 'sequelize';
import { sequelize } from '../config/database';
import { Barrio } from '../models/barrio.model';
import { Customer, CustomerCreationAttributes } from '../models/customer.model';
import { User } from '../models/user.model';
import { Zone } from '../models/zone.model';
import { PriceList } from '../shared/types/enums';
import { PaginationOptions } from '../shared/utils/pagination';

// Las columnas normalizadas son internas (anti-duplicados): no se exponen.
const PUBLIC_ATTRIBUTES = {
  exclude: ['cuitNorm', 'dniNorm', 'phoneNorm', 'emailNorm', 'addressNorm'],
};
const BARRIO_INCLUDE = {
  model: Barrio,
  as: 'barrio',
  attributes: ['id', 'name', 'zoneId'],
  include: [{ model: Zone, as: 'zone', attributes: ['id', 'zoneName'] }],
};
const INCLUDE = [
  BARRIO_INCLUDE,
  { model: User, as: 'seller', attributes: ['id', 'name', 'lastname'] },
  { model: User, as: 'duplicateAuthorizedBy', attributes: ['id', 'name', 'lastname'] },
];

export interface CustomerFilters {
  search?: string;
  priceList?: PriceList;
  sellerId?: string;
  zoneId?: string;
  barrioId?: string;
  isActive?: boolean;
}

export interface NormalizedKeys {
  cuitNorm: string | null;
  dniNorm: string | null;
  phoneNorm: string | null;
  emailNorm: string | null;
  addressNorm: string | null;
  /** DNI deducido del CUIT/CUIL nuevo (persona física). */
  dniFromCuit: string | null;
}

export class CustomerRepository {
  /**
   * Serializa la asignación de números de cliente: dos altas simultáneas no
   * pueden calcular el mismo "primer número libre". El lock se libera solo al
   * terminar la transacción.
   */
  async lockNumberAssignment(t: Transaction): Promise<void> {
    await sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('customers_customer_number'));`, {
      transaction: t,
    });
  }

  async isNumberTaken(customerNumber: number, t?: Transaction): Promise<boolean> {
    return (await Customer.count({ where: { customerNumber }, transaction: t })) > 0;
  }

  /** Primer número libre dentro de [start, end], o null si el rango está lleno. */
  async firstFreeInRange(start: number, end: number, t: Transaction): Promise<number | null> {
    const [rows] = (await sequelize.query(
      `SELECT n FROM generate_series(CAST(:start AS integer), CAST(:end AS integer)) AS n
       WHERE NOT EXISTS (SELECT 1 FROM customers c WHERE c.customer_number = n)
       ORDER BY n LIMIT 1;`,
      { replacements: { start, end }, transaction: t }
    )) as [{ n: number }[], unknown];
    return rows[0]?.n ?? null;
  }

  /** Primer número libre (>= 1) que no pertenece a ningún rango de vendedor. */
  async firstFreeOutsideRanges(t: Transaction): Promise<number> {
    const [rows] = (await sequelize.query(
      `SELECT n FROM generate_series(
         1,
         GREATEST(
           (SELECT COALESCE(MAX(customer_number), 0) FROM customers),
           (SELECT COALESCE(MAX(range_end), 0) FROM customer_number_ranges)
         ) + 1
       ) AS n
       WHERE NOT EXISTS (SELECT 1 FROM customers c WHERE c.customer_number = n)
         AND NOT EXISTS (
           SELECT 1 FROM customer_number_ranges r WHERE n BETWEEN r.range_start AND r.range_end
         )
       ORDER BY n LIMIT 1;`,
      { transaction: t }
    )) as [{ n: number }[], unknown];
    return rows[0].n;
  }

  findAll(filters: CustomerFilters, pagination: PaginationOptions) {
    const where: WhereOptions = {};
    if (filters.priceList) Object.assign(where, { priceList: filters.priceList });
    if (filters.sellerId) Object.assign(where, { sellerId: filters.sellerId });
    if (filters.barrioId) Object.assign(where, { barrioId: filters.barrioId });
    if (filters.isActive !== undefined) Object.assign(where, { isActive: filters.isActive });
    if (filters.search) {
      const q = filters.search.trim();
      const digits = q.replace(/\D/g, '');
      const or: WhereOptions[] = [
        { businessName: { [Op.iLike]: `%${q}%` } },
        { contactName: { [Op.iLike]: `%${q}%` } },
        { address: { [Op.iLike]: `%${q}%` } },
      ];
      if (digits.length > 0) {
        if (/^\d+$/.test(q) && q.length <= 9) or.push({ customerNumber: Number(q) });
        or.push({ cuitNorm: { [Op.like]: `%${digits}%` } });
        or.push({ dniNorm: { [Op.like]: `%${digits}%` } });
        or.push({ phoneNorm: { [Op.like]: `%${digits}%` } });
      }
      Object.assign(where, { [Op.or]: or });
    }

    return Customer.findAndCountAll({
      where,
      attributes: PUBLIC_ATTRIBUTES,
      // Filtro por zona: solo clientes cuyo barrio pertenece a esa zona.
      include: filters.zoneId
        ? INCLUDE.map((i) =>
            i === BARRIO_INCLUDE ? { ...i, where: { zoneId: filters.zoneId }, required: true } : i
          )
        : INCLUDE,
      order: [['customerNumber', 'ASC']],
      limit: pagination.limit,
      offset: pagination.offset,
    });
  }

  findById(id: string) {
    return Customer.findByPk(id, { attributes: PUBLIC_ATTRIBUTES, include: INCLUDE });
  }

  findRawById(id: string) {
    return Customer.findByPk(id);
  }

  findByNumber(customerNumber: number) {
    return Customer.findOne({
      where: { customerNumber },
      attributes: PUBLIC_ATTRIBUTES,
      include: INCLUDE,
    });
  }

  /** Clientes que coinciden en al menos uno de los datos clave (excepto `excludeId`). */
  findMatches(keys: Partial<NormalizedKeys>, excludeId?: string) {
    const or: WhereOptions[] = [];
    const dnis = [keys.dniNorm, keys.dniFromCuit].filter((d): d is string => !!d);
    if (keys.cuitNorm) or.push({ cuitNorm: keys.cuitNorm });
    if (dnis.length > 0) {
      or.push({ dniNorm: { [Op.in]: dnis } });
      // CUIT/CUIL de persona física existentes que contienen ese DNI.
      for (const dni of dnis) {
        or.push({ cuitNorm: { [Op.regexp]: `^(20|23|24|27)${dni.padStart(8, '0')}[0-9]$` } });
      }
    }
    if (keys.phoneNorm) or.push({ phoneNorm: keys.phoneNorm });
    if (keys.emailNorm) or.push({ emailNorm: keys.emailNorm });
    if (keys.addressNorm) or.push({ addressNorm: keys.addressNorm });
    if (or.length === 0) return Promise.resolve([] as Customer[]);

    const where: WhereOptions = { [Op.or]: or };
    if (excludeId) Object.assign(where, { id: { [Op.ne]: excludeId } });
    return Customer.findAll({ where, order: [['customerNumber', 'ASC']], limit: 20 });
  }

  create(data: CustomerCreationAttributes, t?: Transaction) {
    return Customer.create(data, { transaction: t });
  }

  countBySeller(sellerId: string, t?: Transaction) {
    return Customer.count({ where: { sellerId }, transaction: t });
  }

  countByBarrio(barrioId: string) {
    return Customer.count({ where: { barrioId } });
  }

  update(id: string, data: Partial<CustomerCreationAttributes>, t?: Transaction) {
    return Customer.update(data, { where: { id }, transaction: t });
  }
}
