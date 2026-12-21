import { Op, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { User } from '../models/user.model';
import { UserSchedule } from '../models/userSchedule.model';
import { Zone } from '../models/zone.model';
import { Barrio } from '../models/barrio.model';
import { DayOfWeek, Role, ScheduleRole } from '../shared/types/enums';
import { CreateScheduleDto } from '../types/userSchedule.types';

export class UserScheduleRepository {
  findByUser(userId: string) {
    return UserSchedule.findAll({
      where: { userId },
      include: [
        {
          model: Zone,
          as: 'zone',
          attributes: ['id', 'zoneName'],
          // Barrios de la zona: el repartidor/vendedor ve qué abarca cada día.
          include: [
            {
              model: Barrio,
              as: 'barrios',
              attributes: ['id', 'name'],
              where: { isActive: true },
              required: false,
            },
          ],
        },
      ],
      order: [
        ['dayOfWeek', 'ASC'],
        [{ model: Zone, as: 'zone' }, { model: Barrio, as: 'barrios' }, 'name', 'ASC'],
      ],
    });
  }

  countByUser(userId: string, t?: Transaction) {
    return UserSchedule.count({ where: { userId }, transaction: t });
  }

  /**
   * Pasa todas las filas del usuario a una sola función de la grilla (cambio de
   * rol VENDEDOR ↔ REPARTIDOR). Si ya tenía la misma zona/día con la función
   * nueva, la fila vieja se descarta para no duplicarla.
   */
  async convertAssignmentType(userId: string, toType: ScheduleRole, t: Transaction) {
    await sequelize.query(
      `DELETE FROM user_schedules old
        USING user_schedules twin
        WHERE old.user_id = :userId AND old.assignment_type <> :toType
          AND twin.user_id = old.user_id AND twin.zone_id = old.zone_id
          AND twin.day_of_week = old.day_of_week AND twin.assignment_type = :toType`,
      { replacements: { userId, toType }, transaction: t }
    );
    await UserSchedule.update(
      { assignmentType: toType },
      { where: { userId, assignmentType: { [Op.ne]: toType } }, transaction: t }
    );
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

  /** Personas que pueden figurar en la grilla: ADMIN, VENDEDOR y REPARTIDOR activos. */
  findStaff() {
    return User.findAll({
      where: { isActive: true, role: { [Op.in]: [Role.ADMIN, Role.SELLER, Role.DRIVER] } },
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
