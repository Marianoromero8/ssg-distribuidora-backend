import { UserRepository } from '../repositories/user.repository';
import { CustomerRepository } from '../repositories/customer.repository';
import { CustomerNumberRangeRepository } from '../repositories/customerNumberRange.repository';
import { UserScheduleRepository } from '../repositories/userSchedule.repository';
import { sequelize } from '../config/database';
import { ForbiddenError } from '../shared/errors/ForbiddenError';
import { SCHEDULE_TYPES_BY_ROLE, canSell } from '../shared/utils/roles';
import { CreateUserDto } from '../types/user.types';
import { hashPassword } from '../shared/utils/hash';
import { AppError } from '../shared/errors/AppError';
import { NotFoundError } from '../shared/errors/NotFoundError';
import { Role, DocumentType } from '../shared/types/enums';

const repo = new UserRepository();
const customerRepo = new CustomerRepository();
const rangeRepo = new CustomerNumberRangeRepository();
const scheduleRepo = new UserScheduleRepository();

export class UserService {
  async getAll() {
    return repo.findAll();
  }

  async getById(id: string) {
    const user = await repo.findById(id);
    if (!user) throw new NotFoundError('User');
    return user;
  }

  async create(data: CreateUserDto) {
    const existing = await repo.findByEmail(data.email);
    if (existing) throw new AppError('Email already in use', 409);

    const hashed = await hashPassword(data.password);
    const user = await repo.create({ ...data, password: hashed });

    const { password: _, ...safe } = user.toJSON();
    return safe;
  }

  async updateStatus(id: string, isActive: boolean) {
    const user = await repo.findById(id);
    if (!user) throw new NotFoundError('User');

    await repo.updateStatus(id, isActive);
    return { id, isActive };
  }

  async updateData(id: string, data: Partial<{ name: string; lastname: string; email: string; phone: string | null; documentType: DocumentType | null; documentNumber: string | null }>) {
    const user = await repo.findById(id);
    if (!user) throw new NotFoundError('User');
    if (data.email) {
      const existing = await repo.findByEmail(data.email);
      if (existing && existing.id !== id) throw new AppError('Email already in use', 409);
    }
    await repo.updateData(id, data);
    return { id, ...data };
  }

  async updateRole(id: string, role: Role, actorId: string) {
    if (id === actorId) throw new ForbiddenError('No podés cambiar tu propio rol');
    const user = await repo.findById(id);
    if (!user) throw new NotFoundError('User');
    if (user.role === role) return { id, role };

    await sequelize.transaction(async (t) => {
      // Si deja de poder vender, no puede quedar como vendedor de clientes ni
      // con rangos de números: hay que reasignarlos antes.
      if (canSell(user.role) && !canSell(role)) {
        const [customers, ranges] = await Promise.all([
          customerRepo.countBySeller(id, t),
          rangeRepo.findBySeller(id, t),
        ]);
        if (customers > 0 || ranges.length > 0) {
          throw new AppError(
            `${user.name} ${user.lastname} es vendedor de ${customers} cliente(s) y tiene ` +
              `${ranges.length} rango(s) de números. Reasignalos a otro vendedor antes de cambiarle el rol.`,
            409
          );
        }
      }
      // Grilla semanal: VENDEDOR ↔ REPARTIDOR conserva sus zonas/días con la
      // función nueva; un rol sin grilla (cliente) exige vaciarla antes.
      const allowed = SCHEDULE_TYPES_BY_ROLE[role];
      if (allowed.length === 1) {
        await scheduleRepo.convertAssignmentType(id, allowed[0], t);
      } else if (allowed.length === 0 && (await scheduleRepo.countByUser(id, t)) > 0) {
        throw new AppError(
          `${user.name} ${user.lastname} tiene zonas asignadas en la grilla. Quitáselas antes de cambiarle el rol.`,
          409
        );
      }
      await repo.updateRole(id, role, t);
    });
    return { id, role };
  }

  async delete(id: string) {
    const user = await repo.findById(id);
    if (!user) throw new NotFoundError('User');
    await repo.delete(id);
  }
}
