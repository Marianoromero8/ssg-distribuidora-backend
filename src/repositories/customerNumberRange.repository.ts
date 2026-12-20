import { Op, Transaction } from 'sequelize';
import { Customer } from '../models/customer.model';
import { CustomerNumberRange } from '../models/customerNumberRange.model';
import { User } from '../models/user.model';

export class CustomerNumberRangeRepository {
  findAll(t?: Transaction) {
    return CustomerNumberRange.findAll({
      include: [{ model: User, as: 'seller', attributes: ['id', 'name', 'lastname'] }],
      order: [['rangeStart', 'ASC']],
      transaction: t,
    });
  }

  findById(id: string) {
    return CustomerNumberRange.findByPk(id);
  }

  findBySeller(sellerId: string, t?: Transaction) {
    return CustomerNumberRange.findAll({
      where: { sellerId },
      order: [['rangeStart', 'ASC']],
      transaction: t,
    });
  }

  /** Rangos que se superponen con [start, end] (excepto `excludeId`). */
  findOverlapping(start: number, end: number, excludeId?: string) {
    return CustomerNumberRange.findAll({
      where: {
        rangeStart: { [Op.lte]: end },
        rangeEnd: { [Op.gte]: start },
        ...(excludeId ? { id: { [Op.ne]: excludeId } } : {}),
      },
      include: [{ model: User, as: 'seller', attributes: ['id', 'name', 'lastname'] }],
    });
  }

  countCustomersInRange(start: number, end: number) {
    return Customer.count({ where: { customerNumber: { [Op.between]: [start, end] } } });
  }

  create(data: { sellerId: string; rangeStart: number; rangeEnd: number }) {
    return CustomerNumberRange.create(data);
  }

  update(id: string, data: Partial<{ sellerId: string; rangeStart: number; rangeEnd: number }>) {
    return CustomerNumberRange.update(data, { where: { id } });
  }

  delete(id: string) {
    return CustomerNumberRange.destroy({ where: { id } });
  }
}
