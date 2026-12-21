import { Router } from 'express';
import { CustomerController } from '../controllers/customer.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validate } from '../middlewares/validate';
import {
  createCustomerSchema,
  customerIdParamsSchema,
  customerNumberParamsSchema,
  getCustomersQuerySchema,
  updateCustomerSchema,
} from '../types/customer.types';
import {
  createRangeSchema,
  rangeIdParamsSchema,
  updateRangeSchema,
} from '../types/customerNumberRange.types';
import { Role } from '../shared/types/enums';

const router = Router();
const ctrl = new CustomerController();
const staff = [authenticate, authorize(Role.ADMIN, Role.SELLER)];
const adminOnly = [authenticate, authorize(Role.ADMIN)];

// Rangos de numeración por vendedor (ADMIN) — antes de '/:id'.
router.get('/number-ranges', ...adminOnly, ctrl.getRanges.bind(ctrl));
router.post(
  '/number-ranges',
  ...adminOnly,
  validate(createRangeSchema),
  ctrl.createRange.bind(ctrl)
);
router.put(
  '/number-ranges/:id',
  ...adminOnly,
  validate(updateRangeSchema),
  ctrl.updateRange.bind(ctrl)
);
router.delete(
  '/number-ranges/:id',
  ...adminOnly,
  validate(rangeIdParamsSchema),
  ctrl.deleteRange.bind(ctrl)
);

// Clientes: lectura y alta para ADMIN y VENDEDOR (el vendedor solo ve los suyos
// y los que da de alta quedan a su nombre); edición solo ADMIN.
router.get('/', ...staff, validate(getCustomersQuerySchema), ctrl.getAll.bind(ctrl));
router.get(
  '/number/:number',
  ...staff,
  validate(customerNumberParamsSchema),
  ctrl.getByNumber.bind(ctrl)
);
router.get('/:id', ...staff, validate(customerIdParamsSchema), ctrl.getById.bind(ctrl));
router.post('/', ...staff, validate(createCustomerSchema), ctrl.create.bind(ctrl));
router.put('/:id', ...adminOnly, validate(updateCustomerSchema), ctrl.update.bind(ctrl));

export default router;
