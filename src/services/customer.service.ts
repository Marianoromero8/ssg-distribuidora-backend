import { Transaction, UniqueConstraintError } from 'sequelize';
import { sequelize } from '../config/database';
import { Customer } from '../models/customer.model';
import {
  CustomerFilters,
  CustomerRepository,
  NormalizedKeys,
} from '../repositories/customer.repository';
import { BarrioRepository } from '../repositories/barrio.repository';
import { CustomerNumberRangeRepository } from '../repositories/customerNumberRange.repository';
import { UserRepository } from '../repositories/user.repository';
import { AppError } from '../shared/errors/AppError';
import { ForbiddenError } from '../shared/errors/ForbiddenError';
import { NotFoundError } from '../shared/errors/NotFoundError';
import { Role } from '../shared/types/enums';
import {
  dniFromCuit,
  normalizeAddress,
  normalizeCuit,
  normalizeDni,
  normalizeEmail,
  normalizePhone,
} from '../shared/utils/normalize';
import { PaginationOptions, buildPaginatedResponse } from '../shared/utils/pagination';
import { canSell } from '../shared/utils/roles';
import { CreateCustomerDto, UpdateCustomerDto } from '../types/customer.types';

const repo = new CustomerRepository();
const rangeRepo = new CustomerNumberRangeRepository();
const userRepo = new UserRepository();
const barrioRepo = new BarrioRepository();

export interface Actor {
  id: string;
  role: Role;
}

export type DuplicateField = 'cuit' | 'dni' | 'phone' | 'email' | 'address';
const STRICT_FIELDS: DuplicateField[] = ['cuit', 'dni'];
const FIELD_LABELS: Record<DuplicateField, string> = {
  cuit: 'CUIT/CUIL',
  dni: 'DNI',
  phone: 'teléfono',
  email: 'email',
  address: 'dirección',
};

export interface DuplicateMatch {
  id: string;
  customerNumber: number;
  businessName: string;
  isActive: boolean;
  fields: DuplicateField[];
}

// Un VENDEDOR solo trabaja con sus propios clientes (vendedor habitual = él).
const isSellerActor = (actor?: Actor) => actor?.role === Role.SELLER;
const OTHER_SELLER_NAME = 'Cliente de otro vendedor';

function buildKeys(data: {
  cuit?: string | null;
  dni?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
}): NormalizedKeys {
  const cuitNorm = normalizeCuit(data.cuit);
  return {
    cuitNorm,
    dniNorm: normalizeDni(data.dni),
    phoneNorm: normalizePhone(data.phone),
    emailNorm: normalizeEmail(data.email),
    addressNorm: normalizeAddress(data.address),
    dniFromCuit: dniFromCuit(cuitNorm),
  };
}

/** Qué datos de `keys` coinciden con el cliente existente `c`. */
function matchedFields(keys: Partial<NormalizedKeys>, c: Customer): DuplicateField[] {
  const fields: DuplicateField[] = [];
  const newDnis = [keys.dniNorm, keys.dniFromCuit].filter((d): d is string => !!d);
  const existingDnis = [c.dniNorm, dniFromCuit(c.cuitNorm)].filter((d): d is string => !!d);
  if (keys.cuitNorm && keys.cuitNorm === c.cuitNorm) fields.push('cuit');
  if (newDnis.some((d) => existingDnis.includes(d))) fields.push('dni');
  if (keys.phoneNorm && keys.phoneNorm === c.phoneNorm) fields.push('phone');
  if (keys.emailNorm && keys.emailNorm === c.emailNorm) fields.push('email');
  if (keys.addressNorm && keys.addressNorm === c.addressNorm) fields.push('address');
  return fields;
}

export class CustomerService {
  async getAll(filters: CustomerFilters, pagination: PaginationOptions, actor?: Actor) {
    const scoped = isSellerActor(actor) ? { ...filters, sellerId: actor!.id } : filters;
    const result = await repo.findAll(scoped, pagination);
    return buildPaginatedResponse(result, pagination);
  }

  // Para un VENDEDOR, un cliente ajeno responde igual que uno inexistente.
  async getById(id: string, actor?: Actor) {
    const customer = await repo.findById(id);
    if (!customer || (isSellerActor(actor) && customer.sellerId !== actor!.id)) {
      throw new NotFoundError('Cliente');
    }
    return customer;
  }

  async getByNumber(customerNumber: number, actor?: Actor) {
    const customer = await repo.findByNumber(customerNumber);
    if (!customer || (isSellerActor(actor) && customer.sellerId !== actor!.id)) {
      throw new NotFoundError(`Cliente N° ${customerNumber}`);
    }
    return customer;
  }

  async create(data: CreateCustomerDto, actor: Actor) {
    const isAdmin = actor.role === Role.ADMIN;
    // El cliente que da de alta un VENDEDOR queda a su nombre (y toma un N° de su rango).
    if (isSellerActor(actor)) {
      if (data.sellerId && data.sellerId !== actor.id) {
        throw new ForbiddenError('Un vendedor solo puede dar de alta clientes a su nombre');
      }
      data = { ...data, sellerId: actor.id };
    }
    if (data.creditLimit != null && !isAdmin) {
      throw new ForbiddenError('Solo un ADMIN puede fijar el límite de crédito');
    }
    if (data.customerNumber !== undefined && !isAdmin) {
      throw new ForbiddenError('Solo un ADMIN puede elegir el N° de cliente a mano');
    }
    if (data.sellerId) await this.assertSeller(data.sellerId);
    await this.assertBarrio(data.barrioId);

    const keys = buildKeys(data);
    const forced = await this.checkDuplicates(keys, actor, data.force === true);

    const { customerNumber: manualNumber, ...fields } = data;
    delete fields.force;
    try {
      const id = await sequelize.transaction(async (t) => {
        const customerNumber = await this.assignNumber(fields.sellerId ?? null, manualNumber, t);
        const created = await repo.create(
          {
            ...fields,
            customerNumber,
            cuitNorm: keys.cuitNorm,
            dniNorm: keys.dniNorm,
            phoneNorm: keys.phoneNorm,
            emailNorm: keys.emailNorm,
            addressNorm: keys.addressNorm,
            ...(forced
              ? { duplicateAuthorizedById: actor.id, duplicateAuthorizedAt: new Date() }
              : {}),
          },
          t
        );
        return created.id;
      });
      return this.getById(id);
    } catch (err) {
      throw this.translateUniqueError(err);
    }
  }

  async update(id: string, data: UpdateCustomerDto, actor: Actor) {
    const current = await repo.findRawById(id);
    if (!current) throw new NotFoundError('Cliente');
    if (data.sellerId) await this.assertSeller(data.sellerId);
    if (data.barrioId && data.barrioId !== current.barrioId) await this.assertBarrio(data.barrioId);

    const merged = {
      cuit: data.cuit !== undefined ? data.cuit : current.cuit,
      dni: data.dni !== undefined ? data.dni : current.dni,
      phone: data.phone !== undefined ? data.phone : current.phone,
      email: data.email !== undefined ? data.email : current.email,
      address: data.address !== undefined ? data.address : current.address,
    };
    if (!merged.cuit && !merged.dni) {
      throw new AppError('Es obligatorio el CUIT/CUIL o, en su defecto, el DNI', 400);
    }
    const keys = buildKeys(merged);

    // Solo se controlan los datos que cambian: un cliente que ya fue
    // autorizado como duplicado no vuelve a frenarse al editar otro campo.
    const changed: Partial<NormalizedKeys> = {};
    if (keys.cuitNorm !== current.cuitNorm) {
      changed.cuitNorm = keys.cuitNorm;
      changed.dniFromCuit = keys.dniFromCuit;
    }
    if (keys.dniNorm !== current.dniNorm) changed.dniNorm = keys.dniNorm;
    if (keys.phoneNorm !== current.phoneNorm) changed.phoneNorm = keys.phoneNorm;
    if (keys.emailNorm !== current.emailNorm) changed.emailNorm = keys.emailNorm;
    if (keys.addressNorm !== current.addressNorm) changed.addressNorm = keys.addressNorm;
    const forced = await this.checkDuplicates(changed, actor, data.force === true, id);

    const fields = { ...data };
    delete fields.force;
    const sellerChanged = data.sellerId !== undefined && data.sellerId !== current.sellerId;
    try {
      await sequelize.transaction(async (t) => {
        // Al cambiar de vendedor el cliente pasa al rango del vendedor nuevo
        // (o fuera de los rangos si no tiene); si su N° ya corresponde, lo conserva.
        const renumber = sellerChanged
          ? await this.renumberForSeller(current.customerNumber, data.sellerId ?? null, t)
          : null;
        await repo.update(
          id,
          {
            ...fields,
            cuitNorm: keys.cuitNorm,
            dniNorm: keys.dniNorm,
            phoneNorm: keys.phoneNorm,
            emailNorm: keys.emailNorm,
            addressNorm: keys.addressNorm,
            ...(forced
              ? { duplicateAuthorizedById: actor.id, duplicateAuthorizedAt: new Date() }
              : {}),
            ...(renumber
              ? {
                  customerNumber: renumber,
                  previousCustomerNumber: current.customerNumber,
                  renumberedAt: new Date(),
                }
              : {}),
          },
          t
        );
      });
    } catch (err) {
      throw this.translateUniqueError(err);
    }
    return this.getById(id);
  }

  /**
   * Control anti-duplicados (spec 6.1). Coincidencia de CUIT/CUIL o DNI →
   * bloqueo estricto para todos. Coincidencia de teléfono, email o dirección →
   * se frena, y solo un ADMIN puede confirmar de todas formas (`force`).
   * Devuelve true si el alta/edición pasa gracias a una autorización ADMIN.
   */
  private async checkDuplicates(
    keys: Partial<NormalizedKeys>,
    actor: Actor,
    force: boolean,
    excludeId?: string
  ): Promise<boolean> {
    const found = await repo.findMatches(keys, excludeId);
    // A un VENDEDOR no se le muestran los datos de clientes de otros vendedores:
    // solo el N° y qué dato coincide.
    const hide = (c: Customer) => isSellerActor(actor) && c.sellerId !== actor.id;
    const matches: DuplicateMatch[] = found
      .map((c) => ({
        id: c.id,
        customerNumber: c.customerNumber,
        businessName: hide(c) ? OTHER_SELLER_NAME : c.businessName,
        isActive: c.isActive,
        fields: matchedFields(keys, c),
      }))
      .filter((m) => m.fields.length > 0);
    if (matches.length === 0) return false;

    const isAdmin = actor.role === Role.ADMIN;
    const strict = matches.some((m) => m.fields.some((f) => STRICT_FIELDS.includes(f)));
    const describe = (m: DuplicateMatch) =>
      `N° ${m.customerNumber} ${m.businessName} (${m.fields.map((f) => FIELD_LABELS[f]).join(', ')})`;

    if (strict) {
      const m = matches.find((x) => x.fields.some((f) => STRICT_FIELDS.includes(f)))!;
      throw new AppError(`Ya existe un cliente con ese CUIT/CUIL o DNI: ${describe(m)}`, 409, {
        code: 'DUPLICATE_CUSTOMER',
        strict: true,
        canForce: false,
        matches,
      });
    }
    if (force) {
      if (!isAdmin)
        throw new ForbiddenError('Solo un ADMIN puede confirmar un cliente con datos repetidos');
      return true;
    }
    throw new AppError(
      `Hay clientes con datos coincidentes: ${matches.map(describe).join('; ')}`,
      409,
      {
        code: 'DUPLICATE_CUSTOMER',
        strict: false,
        canForce: isAdmin,
        matches,
      }
    );
  }

  /**
   * Número de cliente: manual (ADMIN, si está libre), o el primer número libre
   * de los rangos del vendedor, o —sin vendedor/rango— el primer número libre
   * fuera de todos los rangos. Serializado con un advisory lock.
   */
  private async assignNumber(
    sellerId: string | null,
    manualNumber: number | undefined,
    t: Transaction
  ): Promise<number> {
    await repo.lockNumberAssignment(t);
    if (manualNumber !== undefined) {
      if (await repo.isNumberTaken(manualNumber, t)) {
        throw new AppError(`El N° de cliente ${manualNumber} ya está en uso`, 409);
      }
      return manualNumber;
    }
    if (sellerId) {
      const ranges = await rangeRepo.findBySeller(sellerId, t);
      if (ranges.length > 0) {
        for (const r of ranges) {
          const n = await repo.firstFreeInRange(r.rangeStart, r.rangeEnd, t);
          if (n !== null) return n;
        }
        const list = ranges.map((r) => `${r.rangeStart}–${r.rangeEnd}`).join(', ');
        throw new AppError(
          `Los números de cliente del vendedor están completos (${list}). Asignale un rango nuevo.`,
          409
        );
      }
    }
    return repo.firstFreeOutsideRanges(t);
  }

  /** Nuevo N° si el actual no corresponde al vendedor; null si se conserva. */
  private async renumberForSeller(
    currentNumber: number,
    sellerId: string | null,
    t: Transaction
  ): Promise<number | null> {
    await repo.lockNumberAssignment(t);
    const inRange = (r: { rangeStart: number; rangeEnd: number }) =>
      currentNumber >= r.rangeStart && currentNumber <= r.rangeEnd;
    const sellerRanges = sellerId ? await rangeRepo.findBySeller(sellerId, t) : [];
    const fits =
      sellerRanges.length > 0
        ? sellerRanges.some(inRange)
        : !(await rangeRepo.findAll(t)).some(inRange);
    if (fits) return null;
    return this.assignNumber(sellerId, undefined, t);
  }

  private async assertBarrio(barrioId: string) {
    const barrio = await barrioRepo.findById(barrioId);
    if (!barrio || !barrio.isActive) throw new NotFoundError('Barrio');
  }

  private async assertSeller(sellerId: string) {
    const seller = await userRepo.findById(sellerId);
    if (!seller || !seller.isActive || !canSell(seller.role)) throw new NotFoundError('Vendedor');
  }

  // Red de seguridad ante dos altas simultáneas con el mismo CUIT/DNI: el
  // índice único de la base gana y se responde como duplicado estricto.
  private translateUniqueError(err: unknown) {
    if (err instanceof UniqueConstraintError) {
      return new AppError('Ya existe un cliente con ese CUIT/CUIL, DNI o N° de cliente', 409, {
        code: 'DUPLICATE_CUSTOMER',
        strict: true,
        canForce: false,
        matches: [],
      });
    }
    return err;
  }
}
