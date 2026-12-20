import { Router } from 'express';
import { StockController } from '../controllers/stock.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validate } from '../middlewares/validate';
import {
  createAdjustmentSchema,
  createShrinkageSchema,
  getStockMovementsQuerySchema,
} from '../types/stock.types';
import { Role } from '../shared/types/enums';

const router = Router();
const ctrl = new StockController();

// Todo el módulo de stock es ADMIN-only.
router.use(authenticate, authorize(Role.ADMIN));

router.get('/movements', validate(getStockMovementsQuerySchema), ctrl.getMovements.bind(ctrl));
router.post('/shrinkage', validate(createShrinkageSchema), ctrl.createShrinkage.bind(ctrl));
router.post('/adjustments', validate(createAdjustmentSchema), ctrl.createAdjustment.bind(ctrl));

export default router;
