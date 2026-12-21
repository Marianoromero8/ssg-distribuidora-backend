import { Role, ScheduleRole } from '../types/enums';

// Qué puede hacer cada rol del personal en la operación. VENDEDOR y REPARTIDOR
// son estrictos (una persona es una sola cosa); un ADMIN puede figurar como
// cualquiera de los dos (los dueños también salen a vender o a repartir).

/** Funciones de la grilla semanal que puede tener cada rol. */
export const SCHEDULE_TYPES_BY_ROLE: Record<Role, ScheduleRole[]> = {
  [Role.ADMIN]: [ScheduleRole.SELLER, ScheduleRole.DRIVER],
  [Role.SELLER]: [ScheduleRole.SELLER],
  [Role.DRIVER]: [ScheduleRole.DRIVER],
  [Role.CLIENT]: [],
};

/** Roles que pueden ser vendedor habitual de un cliente / tener rango de números. */
export const SELLER_ROLES: Role[] = [Role.ADMIN, Role.SELLER];

export const canSell = (role: Role) => SELLER_ROLES.includes(role);
