import { UniqueConstraintError } from 'sequelize';
import { BarrioFilters, BarrioRepository } from '../repositories/barrio.repository';
import { CustomerRepository } from '../repositories/customer.repository';
import { ZoneRepository } from '../repositories/zone.repository';
import { AppError } from '../shared/errors/AppError';
import { NotFoundError } from '../shared/errors/NotFoundError';
import { normalizeAddress } from '../shared/utils/normalize';
import { CreateBarrioDto, UpdateBarrioDto } from '../types/barrio.types';

const repo = new BarrioRepository();
const zoneRepo = new ZoneRepository();
const customerRepo = new CustomerRepository();

export class BarrioService {
  getAll(filters: BarrioFilters) {
    return repo.findAll(filters);
  }

  async create(zoneId: string, data: CreateBarrioDto) {
    await this.assertZone(zoneId);
    const nameNorm = await this.assertFreeName(data.name);
    try {
      const barrio = await repo.create({ name: data.name, nameNorm, zoneId });
      return repo.findById(barrio.id);
    } catch (err) {
      throw this.translateUniqueError(err);
    }
  }

  async update(id: string, data: UpdateBarrioDto) {
    const barrio = await repo.findById(id);
    if (!barrio) throw new NotFoundError('Barrio');
    const changes: Parameters<BarrioRepository['update']>[1] = {};
    if (data.name !== undefined) {
      changes.name = data.name;
      changes.nameNorm = await this.assertFreeName(data.name, id);
    }
    if (data.zoneId !== undefined && data.zoneId !== barrio.zoneId) {
      await this.assertZone(data.zoneId);
      changes.zoneId = data.zoneId;
    }
    if (data.isActive !== undefined) changes.isActive = data.isActive;
    try {
      await repo.update(id, changes);
    } catch (err) {
      throw this.translateUniqueError(err);
    }
    return repo.findById(id);
  }

  async delete(id: string) {
    const barrio = await repo.findById(id);
    if (!barrio) throw new NotFoundError('Barrio');
    const customers = await customerRepo.countByBarrio(id);
    if (customers > 0) {
      throw new AppError(
        `No se puede borrar "${barrio.name}": tiene ${customers} cliente(s). Pasalos a otro barrio o desactivalo.`,
        409
      );
    }
    await repo.delete(id);
  }

  private async assertZone(zoneId: string) {
    const zone = await zoneRepo.findById(zoneId);
    if (!zone || !zone.isActive) throw new NotFoundError('Zona');
  }

  /** Devuelve el nombre normalizado si ningún otro barrio lo usa. */
  private async assertFreeName(name: string, excludeId?: string) {
    const nameNorm = normalizeAddress(name);
    if (!nameNorm) throw new AppError('Nombre de barrio inválido', 400);
    const existing = await repo.findByNorm(nameNorm, excludeId);
    if (existing) {
      const zoneName = existing.zone?.zoneName;
      throw new AppError(
        `Ya existe el barrio "${existing.name}"${zoneName ? ` en la zona ${zoneName}` : ''}`,
        409
      );
    }
    return nameNorm;
  }

  // Dos altas simultáneas del mismo barrio: gana el índice único de la base.
  private translateUniqueError(err: unknown) {
    if (err instanceof UniqueConstraintError) return new AppError('Ese barrio ya existe', 409);
    return err;
  }
}
