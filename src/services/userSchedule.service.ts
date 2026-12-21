import { UserScheduleRepository } from '../repositories/userSchedule.repository';
import { UserRepository } from '../repositories/user.repository';
import { ZoneRepository } from '../repositories/zone.repository';
import { CreateScheduleDto } from '../types/userSchedule.types';
import { AppError } from '../shared/errors/AppError';
import { NotFoundError } from '../shared/errors/NotFoundError';
import { Role, ScheduleRole } from '../shared/types/enums';
import { SCHEDULE_TYPES_BY_ROLE } from '../shared/utils/roles';

const repo = new UserScheduleRepository();
const userRepo = new UserRepository();
const zoneRepo = new ZoneRepository();

const ROLE_LABEL: Record<Role, string> = {
  [Role.ADMIN]: 'ADMIN',
  [Role.SELLER]: 'vendedor',
  [Role.DRIVER]: 'repartidor',
  [Role.CLIENT]: 'cliente',
};

/** Un VENDEDOR solo va como vendedor y un REPARTIDOR solo como repartidor. */
export function assertScheduleType(
  person: { name: string; lastname: string; role: Role },
  type: ScheduleRole
) {
  if (SCHEDULE_TYPES_BY_ROLE[person.role].includes(type)) return;
  const as = type === ScheduleRole.SELLER ? 'vendedor' : 'repartidor';
  throw new AppError(
    `${person.name} ${person.lastname} es ${ROLE_LABEL[person.role]}: no puede figurar como ${as}`,
    400
  );
}

export class UserScheduleService {
  async getByUser(userId: string) {
    const user = await userRepo.findById(userId);
    if (!user) throw new NotFoundError('User');
    return repo.findByUser(userId);
  }

  async create(userId: string, data: CreateScheduleDto) {
    const user = await userRepo.findById(userId);
    if (!user) throw new NotFoundError('User');

    assertScheduleType(user, data.assignmentType);

    const zone = await zoneRepo.findById(data.zoneId);
    if (!zone) throw new NotFoundError('Zone');

    const duplicate = await repo.findDuplicate(
      userId,
      data.zoneId,
      data.dayOfWeek,
      data.assignmentType
    );
    if (duplicate) throw new AppError('Schedule entry already exists for this day and zone', 409);

    return repo.create(userId, data);
  }

  async delete(userId: string, scheduleId: string) {
    const schedule = await repo.findById(scheduleId);
    if (!schedule || schedule.userId !== userId) throw new NotFoundError('Schedule');
    await repo.delete(scheduleId);
  }
}
