import { BarrioRepository } from '../repositories/barrio.repository';
import { ZoneRepository } from '../repositories/zone.repository';
import { CreateZoneDto, UpdateZoneDto } from '../types/zone.types';
import { AppError } from '../shared/errors/AppError';
import { NotFoundError } from '../shared/errors/NotFoundError';

const repo = new ZoneRepository();
const barrioRepo = new BarrioRepository();

export class ZoneService {
  async getAll() {
    return repo.findAll();
  }

  async getAllActive() {
    return repo.findAllActive();
  }

  async getById(id: string) {
    const zone = await repo.findById(id);
    if (!zone) throw new NotFoundError('Zone');
    return zone;
  }

  async create(data: CreateZoneDto) {
    const existing = await repo.findByName(data.zoneName);
    if (existing) throw new AppError('Zone name already exists', 409);
    return repo.create(data);
  }

  async update(id: string, data: UpdateZoneDto) {
    const zone = await repo.findById(id);
    if (!zone) throw new NotFoundError('Zone');
    await repo.update(id, data);
    return repo.findById(id);
  }

  async delete(id: string) {
    const zone = await repo.findById(id);
    if (!zone) throw new NotFoundError('Zone');
    const barrios = await barrioRepo.countByZone(id);
    if (barrios > 0) {
      throw new AppError(
        `No se puede borrar "${zone.zoneName}": tiene ${barrios} barrio(s). Movelos a otra zona o borralos primero.`,
        409
      );
    }
    await repo.delete(id);
  }
}
