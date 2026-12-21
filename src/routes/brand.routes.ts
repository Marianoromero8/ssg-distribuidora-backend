import { Router } from 'express';
import { BrandController } from '../controllers/brand.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validate } from '../middlewares/validate';
import { upload } from '../middlewares/upload';
import { createBrandSchema, updateBrandSchema } from '../types/brand.types';
import { Role } from '../shared/types/enums';

const router = Router();
const ctrl = new BrandController();

router.get('/', ctrl.getAll.bind(ctrl));
router.get('/admin', authenticate, authorize(Role.ADMIN, Role.SELLER), ctrl.getAllAdmin.bind(ctrl));
router.get('/admin/all', authenticate, authorize(Role.ADMIN, Role.SELLER), ctrl.getAllAdminUnpaginated.bind(ctrl));
router.get('/:id', ctrl.getById.bind(ctrl));

router.post('/', authenticate, authorize(Role.ADMIN), validate(createBrandSchema), ctrl.create.bind(ctrl));
router.put('/:id', authenticate, authorize(Role.ADMIN), validate(updateBrandSchema), ctrl.update.bind(ctrl));
router.patch('/:id/status', authenticate, authorize(Role.ADMIN), ctrl.toggleStatus.bind(ctrl));
router.patch('/:id/image', authenticate, authorize(Role.ADMIN), upload.single('image'), ctrl.uploadImage.bind(ctrl));
router.delete('/:id', authenticate, authorize(Role.ADMIN), ctrl.delete.bind(ctrl));

export default router;
