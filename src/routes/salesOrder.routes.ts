import { Router } from 'express';
import { SalesOrderController } from '../controllers/salesOrder.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validate } from '../middlewares/validate';
import { Role } from '../shared/types/enums';
import {
  cancelSalesOrderSchema,
  createSalesOrderSchema,
  getSalesOrdersQuerySchema,
  salesOrderIdParamsSchema,
  setWeightsSchema,
  updateSalesOrderSchema,
  weighablesQuerySchema,
} from '../types/salesOrder.types';

// Pedidos de venta: ADMIN (oficina) ve y maneja todos; el VENDEDOR solo los
// suyos, y los edita o cancela mientras no se hayan impreso.
const router = Router();
const ctrl = new SalesOrderController();
router.use(authenticate, authorize(Role.ADMIN, Role.SELLER));

router.get('/meta', ctrl.getMeta.bind(ctrl));
router.get('/summary', validate(getSalesOrdersQuerySchema), ctrl.getSummary.bind(ctrl));
// Pesables (oficina): planilla del día y carga de pesos reales.
router.get(
  '/weighables',
  authorize(Role.ADMIN),
  validate(weighablesQuerySchema),
  ctrl.getWeighables.bind(ctrl)
);
router.put(
  '/weights',
  authorize(Role.ADMIN),
  validate(setWeightsSchema),
  ctrl.setWeights.bind(ctrl)
);
router.get('/', validate(getSalesOrdersQuerySchema), ctrl.getAll.bind(ctrl));
router.get('/:id', validate(salesOrderIdParamsSchema), ctrl.getById.bind(ctrl));
router.post('/', validate(createSalesOrderSchema), ctrl.create.bind(ctrl));
router.put('/:id', validate(updateSalesOrderSchema), ctrl.update.bind(ctrl));
router.post('/:id/cancel', validate(cancelSalesOrderSchema), ctrl.cancel.bind(ctrl));

export default router;
