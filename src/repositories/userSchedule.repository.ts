import { Op, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { User } from '../models/user.model';
import { UserSchedule } from '../models/userSchedule.model';
import { Zone } from '../models/zone.model';
import { DayOfWeek, Role, ScheduleRole } from '../shared/types/enums';
import { CreateScheduleDto } from '../types/userSchedule.types';

export class UserScheduleRepository {
  findByUser(userId: string) {
    return UserSchedule.findAll({
      where: { userId },
      include: [{ model: Zone, as: 'zone', attributes: ['id', 'zoneName'] }],
      order: [['dayOfWeek', 'ASC']],
    });
  }

  findById(id: string) {
    return UserSchedule.findByPk(id);
  }

  findDuplicate(userId: string, zoneId: string, dayOfWeek: string, assignmentType: string) {
    return UserSchedule.findOne({ where: { userId, zoneId, dayOfWeek, assignmentType } });
  }

  create(userId: string, data: CreateScheduleDto) {
    return UserSchedule.create({ userId, ...data });
  }

  delete(id: string) {
    return UserSchedule.destroy({ where: { id } });
  }

  // --- Grilla semanal ---

  /** Personas que pueden figurar en la grilla: ADMIN y EMPLOYEE activos. */
  findStaff() {
    return User.findAll({
      where: { isActive: true, role: { [Op.in]: [Role.ADMIN, Role.EMPLOYEE] } },
      attributes: ['id', 'name', 'lastname', 'role'],
      order: [
        ['name', 'ASC'],
        ['lastname', 'ASC'],
      ],
    });
  }

  findGrid() {
    return UserSchedule.findAll({
      include: [{ model: Zone, as: 'zone', attributes: ['id', 'zoneName', 'isActive'] }],
      order: [[{ model: Zone, as: 'zone' }, 'zoneName', 'ASC']],
    });
  }

  findCell(userId: string, dayOfWeek: DayOfWeek, assignmentType: ScheduleRole, t?: Transaction) {
    return UserSchedule.findAll({
      where: { userId, dayOfWeek, assignmentType },
      include: [{ model: Zone, as: 'zone', attributes: ['id', 'zoneName', 'isActive'] }],
      transaction: t,
    });
  }

  /** Serializa dos guardados simultáneos de la misma celda. */
  async lockCell(
    userId: string,
    dayOfWeek: DayOfWeek,
    assignmentType: ScheduleRole,
    t: Transaction
  ) {
    await sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:key))', {
      replacements: { key: `user_schedules:${userId}:${dayOfWeek}:${assignmentType}` },
      transaction: t,
    });
  }

  async replaceCell(
    userId: string,
    dayOfWeek: DayOfWeek,
    assignmentType: ScheduleRole,
    zoneIds: string[],
    t: Transaction
  ) {
    await UserSchedule.destroy({ where: { userId, dayOfWeek, assignmentType }, transaction: t });
    await UserSchedule.bulkCreate(
      zoneIds.map((zoneId) => ({ userId, dayOfWeek, assignmentType, zoneId })),
      { transaction: t }
    );
  }
}
