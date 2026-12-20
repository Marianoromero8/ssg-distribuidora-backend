import { Request, Response } from 'express';
import { StockService } from '../services/stock.service';
import { getPagination } from '../shared/utils/pagination';
import { StockMovementType } from '../shared/types/enums';
import { CreateAdjustmentDto, CreateShrinkageDto } from '../types/stock.types';

const service = new StockService();

export class StockController {
  async getMovements(req: Request, res: Response) {
    const pagination = getPagination(req);
    const { productId, type, dateFrom, dateTo } = req.query as {
      productId?: string;
      type?: StockMovementType;
      dateFrom?: Date;
      dateTo?: Date;
    };
    const result = await service.getMovements({ productId, type, dateFrom, dateTo }, pagination);
    res.json({ status: 'success', data: result });
  }

  async createShrinkage(req: Request, res: Response) {
    const { productId, quantity, note } = req.body as CreateShrinkageDto;
    const [result] = await service.applyMovements([{ productId, quantity: -quantity }], {
      type: StockMovementType.SHRINKAGE,
      note,
      userId: req.user?.id,
    });
    res.status(201).json({ status: 'success', data: result });
  }

  async createAdjustment(req: Request, res: Response) {
    const { productId, newStock, note } = req.body as CreateAdjustmentDto;
    const result = await service.setStock(productId, newStock, {
      type: StockMovementType.MANUAL_ADJUSTMENT,
      note,
      userId: req.user?.id,
    });
    res.status(201).json({ status: 'success', data: result });
  }
}
