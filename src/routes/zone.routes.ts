import { Router } from 'express';
import { BarrioController } from '../controllers/barrio.controller';
import { ZoneController } from '../controllers/zone.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validate } from '../middlewares/validate';
import {
  barrioIdParamsSchema,
  createBarrioSchema,
  getBarriosQuerySchema,
  setGridCellSchema,
  updateBarrioSchema,
} from '../types/barrio.types';
import { createZoneSchema, updateZoneSchema } from '../types/zone.types';
import { Role } from '../shared/types/enums';

const router = Router();
const ctrl = new ZoneController();
const barrios = new BarrioController();

// Barrios (lectura: también EMPLOYEE, para elegir el barrio al dar de alta un cliente)
// y grilla semanal. Van antes de '/:id' para que no los tome como un id de zona.
router.get(
  '/barrios',
  authenticate,
  authorize(Role.ADMIN, Role.EMPLOYEE),
  validate(getBarriosQuerySchema),
  barrios.getAll.bind(barrios)
);
router.put(
  '/barrios/:barrioId',
  authenticate,
  authorize(Role.ADMIN),
  validate(updateBarrioSchema),
  barrios.update.bind(barrios)
);
router.delete(
  '/barrios/:barrioId',
  authenticate,
  authorize(Role.ADMIN),
  validate(barrioIdParamsSchema),
  barrios.delete.bind(barrios)
);
router.get('/grid', authenticate, authorize(Role.ADMIN), barrios.getGrid.bind(barrios));
router.put(
  '/grid',
  authenticate,
  authorize(Role.ADMIN),
  validate(setGridCellSchema),
  barrios.setGridCell.bind(barrios)
);

// Any authenticated user can read zones (needed to show in user schedule)
router.get('/', authenticate, authorize(Role.ADMIN, Role.EMPLOYEE), ctrl.getAll.bind(ctrl));
router.get('/active', ctrl.getAllActive.bind(ctrl));
router.get('/:id', authenticate, authorize(Role.ADMIN, Role.EMPLOYEE), ctrl.getById.bind(ctrl));

router.post('/', authenticate, authorize(Role.ADMIN), validate(createZoneSchema), ctrl.create.bind(ctrl));
router.put('/:id', authenticate, authorize(Role.ADMIN), validate(updateZoneSchema), ctrl.update.bind(ctrl));
router.delete('/:id', authenticate, authorize(Role.ADMIN), ctrl.delete.bind(ctrl));
router.post(
  '/:id/barrios',
  authenticate,
  authorize(Role.ADMIN),
  validate(createBarrioSchema),
  barrios.create.bind(barrios)
);

export default router;
