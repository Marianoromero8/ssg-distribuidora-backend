import { CustomerNumberRangeRepository } from '../repositories/customerNumberRange.repository';
import { UserRepository } from '../repositories/user.repository';
import { AppError } from '../shared/errors/AppError';
import { NotFoundError } from '../shared/errors/NotFoundError';
import type { User } from '../models/user.model';
import { canSell } from '../shared/utils/roles';

const repo = new CustomerNumberRangeRepository();
const userRepo = new UserRepository();

type RangeWithSeller = { seller?: Pick<User, 'name' | 'lastname'> | null };

function sellerName(r: RangeWithSeller) {
  return r.seller ? `${r.seller.name} ${r.seller.lastname}` : 'otro vendedor';
}

export class CustomerNumberRangeService {
  async getAll() {
    const ranges = await repo.findAll();
    return Promise.all(
      ranges.map(async (r) => {
        const used = await repo.countCustomersInRange(r.rangeStart, r.rangeEnd);
        const size = r.rangeEnd - r.rangeStart + 1;
        return { ...r.toJSON(), used, available: size - used, size };
      })
    );
  }

  async create(data: { sellerId: string; rangeStart: number; rangeEnd: number }) {
    await this.validate(data.sellerId, data.rangeStart, data.rangeEnd);
    return repo.create(data);
  }

  async update(
    id: string,
    data: Partial<{ sellerId: string; rangeStart: number; rangeEnd: number }>
  ) {
    const current = await repo.findById(id);
    if (!current) throw new NotFoundError('Rango');
    const merged = {
      sellerId: data.sellerId ?? current.sellerId,
      rangeStart: data.rangeStart ?? current.rangeStart,
      rangeEnd: data.rangeEnd ?? current.rangeEnd,
    };
    await this.validate(merged.sellerId, merged.rangeStart, merged.rangeEnd, id);
    await repo.update(id, merged);
    return repo.findById(id);
  }

  async delete(id: string) {
    const current = await repo.findById(id);
    if (!current) throw new NotFoundError('Rango');
    // Borrar un rango no renumera a nadie: los clientes conservan su número.
    await repo.delete(id);
  }

  private async validate(sellerId: string, start: number, end: number, excludeId?: string) {
    if (start > end) throw new AppError('El número inicial no puede ser mayor que el final', 400);
    const seller = await userRepo.findById(sellerId);
    if (!seller || !seller.isActive || !canSell(seller.role)) throw new NotFoundError('Vendedor');
    const overlapping = await repo.findOverlapping(start, end, excludeId);
    if (overlapping.length > 0) {
      const o = overlapping[0] as (typeof overlapping)[0] & RangeWithSeller;
      throw new AppError(
        `El rango se superpone con ${o.rangeStart}–${o.rangeEnd} de ${sellerName(o)}`,
        409
      );
    }
  }
}
