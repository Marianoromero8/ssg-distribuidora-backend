import { Op, WhereOptions } from 'sequelize';
import { Barrio } from '../models/barrio.model';
import { Zone } from '../models/zone.model';

export interface BarrioFilters {
  zoneId?: string;
  isActive?: boolean;
}

const INCLUDE_ZONE = [{ model: Zone, as: 'zone', attributes: ['id', 'zoneName', 'isActive'] }];

export class BarrioRepository {
  findAll(filters: BarrioFilters = {}) {
    const where: WhereOptions = {};
    if (filters.zoneId) Object.assign(where, { zoneId: filters.zoneId });
    if (filters.isActive !== undefined) Object.assign(where, { isActive: filters.isActive });
    return Barrio.findAll({
      where,
      attributes: { exclude: ['nameNorm'] },
      include: INCLUDE_ZONE,
      order: [
        [{ model: Zone, as: 'zone' }, 'zoneName', 'ASC'],
        ['name', 'ASC'],
      ],
    });
  }

  findById(id: string) {
    return Barrio.findByPk(id, { attributes: { exclude: ['nameNorm'] }, include: INCLUDE_ZONE });
  }

  findByNorm(nameNorm: string, excludeId?: string) {
    const where: WhereOptions = { nameNorm };
    if (excludeId) Object.assign(where, { id: { [Op.ne]: excludeId } });
    return Barrio.findOne({ where, include: INCLUDE_ZONE });
  }

  countByZone(zoneId: string) {
    return Barrio.count({ where: { zoneId } });
  }

  create(data: { name: string; nameNorm: string; zoneId: string }) {
    return Barrio.create(data);
  }

  update(
    id: string,
    data: Partial<{ name: string; nameNorm: string; zoneId: string; isActive: boolean }>
  ) {
    return Barrio.update(data, { where: { id } });
  }

  delete(id: string) {
    return Barrio.destroy({ where: { id } });
  }
}
