import { Request, Response } from 'express';
import { SalesOrderFilters } from '../repositories/salesOrder.repository';
import { SalesOrderService } from '../services/salesOrder.service';
import { SalesOrderStatus } from '../shared/types/enums';
import { getPagination } from '../shared/utils/pagination';

const service = new SalesOrderService();

function filtersFrom(req: Request): SalesOrderFilters {
  const q = req.query as Record<string, string | undefined>;
  return {
    deliveryDate: q.deliveryDate,
    dateFrom: q.dateFrom,
    dateTo: q.dateTo,
    sellerId: q.sellerId,
    customerId: q.customerId,
    status: q.status as SalesOrderStatus | undefined,
    search: q.search || undefined,
  };
}

export class SalesOrderController {
  getMeta(_req: Request, res: Response) {
    res.json({ status: 'success', data: service.getMeta() });
  }

  async getAll(req: Request, res: Response) {
    const data = await service.getAll(filtersFrom(req), getPagination(req), req.user!);
    res.json({ status: 'success', data });
  }

  async getSummary(req: Request, res: Response) {
    const data = await service.getSummary(filtersFrom(req), req.user!);
    res.json({ status: 'success', data });
  }

  async getById(req: Request, res: Response) {
    res.json({ status: 'success', data: await service.getById(req.params.id, req.user!) });
  }

  async create(req: Request, res: Response) {
    const order = await service.create(req.body, req.user!);
    res.status(201).json({ status: 'success', data: order });
  }

  async update(req: Request, res: Response) {
    const order = await service.update(req.params.id, req.body, req.user!);
    res.json({ status: 'success', data: order });
  }

  async getWeighables(req: Request, res: Response) {
    const data = await service.getWeighables(req.query.deliveryDate as string);
    res.json({ status: 'success', data });
  }

  async setWeights(req: Request, res: Response) {
    const data = await service.setWeights(req.body.items, req.user!);
    res.json({ status: 'success', data });
  }

  async cancel(req: Request, res: Response) {
    const order = await service.cancel(req.params.id, req.body.reason, req.user!);
    res.json({ status: 'success', data: order });
  }
}
