import { sequelize } from '../config/database';
import { UserScheduleRepository } from '../repositories/userSchedule.repository';
import { ZoneRepository } from '../repositories/zone.repository';
import { AppError } from '../shared/errors/AppError';
import { NotFoundError } from '../shared/errors/NotFoundError';
import { SetGridCellDto } from '../types/barrio.types';
import { assertScheduleType } from './userSchedule.service';

const scheduleRepo = new UserScheduleRepository();
const zoneRepo = new ZoneRepository();

// Grilla semanal (spec 4.1): qué zonas le tocan a cada vendedor (preventa) y a
// cada repartidor (entrega) en cada día. Usa las mismas filas de user_schedules
// que el horario de /usuarios y /perfil.
export class ZoneGridService {
  async getGrid() {
    const [people, entries] = await Promise.all([
      scheduleRepo.findStaff(),
      scheduleRepo.findGrid(),
    ]);
    return { people, entries };
  }

  async setCell(data: SetGridCellDto) {
    const staff = await scheduleRepo.findStaff();
    const person = staff.find((u) => u.id === data.userId);
    if (!person) throw new NotFoundError('Usuario');
    assertScheduleType(person, data.assignmentType);

    const zoneIds = [...new Set(data.zoneIds)];
    for (const zoneId of zoneIds) {
      const zone = await zoneRepo.findById(zoneId);
      if (!zone) throw new NotFoundError('Zona');
      if (!zone.isActive) throw new AppError(`La zona ${zone.zoneName} está desactivada`, 400);
    }

    return sequelize.transaction(async (t) => {
      await scheduleRepo.lockCell(data.userId, data.dayOfWeek, data.assignmentType, t);
      await scheduleRepo.replaceCell(data.userId, data.dayOfWeek, data.assignmentType, zoneIds, t);
      return scheduleRepo.findCell(data.userId, data.dayOfWeek, data.assignmentType, t);
    });
  }
}
