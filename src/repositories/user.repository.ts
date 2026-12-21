import { Transaction } from 'sequelize';
import { User } from '../models/user.model';
import { sequelize } from '../config/database';
import { CreateUserDto } from '../types/user.types';
import { Role, DocumentType } from '../shared/types/enums';

export class UserRepository {
  findAll() {
    return User.findAll({
      attributes: { exclude: ['password'] },
      order: [['createdAt', 'DESC']],
    });
  }

  findById(id: string) {
    return User.findByPk(id, { attributes: { exclude: ['password'] } });
  }

  /** Lo mínimo para autenticar un request: rol y estado actuales. */
  findAuthInfo(id: string) {
    return User.findByPk(id, { attributes: ['id', 'email', 'role', 'isActive'] });
  }

  // Migración idempotente al arrancar: el rol EMPLOYEE se separó en VENDEDOR y
  // REPARTIDOR; los EMPLOYEE existentes pasan a VENDEDOR y un ADMIN corrige a
  // los repartidores desde /usuarios. ('EMPLOYEE' sigue existiendo en el ENUM de
  // Postgres porque sync solo agrega valores, nunca los borra.)
  async migrateEmployeeRole() {
    const [, affected] = await sequelize.query(
      `UPDATE users SET role = 'SELLER' WHERE role::text = 'EMPLOYEE';`
    );
    const count = (affected as { rowCount?: number } | undefined)?.rowCount ?? 0;
    if (count > 0) console.log(`Role EMPLOYEE → SELLER for ${count} users.`);
  }

  findByEmail(email: string) {
    return User.findOne({ where: { email } });
  }

  create(data: CreateUserDto & { password: string }) {
    return User.create({
      name: data.name,
      lastname: data.lastname,
      email: data.email,
      password: data.password,
      phone: data.phone ?? null,
      documentType: data.documentType ?? null,
      documentNumber: data.documentNumber ?? null,
      role: data.role ?? Role.CLIENT,
    });
  }

  updateStatus(id: string, isActive: boolean) {
    return User.update({ isActive }, { where: { id } });
  }

  updateRole(id: string, role: Role, t?: Transaction) {
    return User.update({ role }, { where: { id }, transaction: t });
  }

  updateData(id: string, data: Partial<{ name: string; lastname: string; email: string; phone: string | null; documentType: DocumentType | null; documentNumber: string | null }>) {
    return User.update(data, { where: { id } });
  }

  delete(id: string) {
    return User.destroy({ where: { id } });
  }
}
