import { Request, Response } from 'express';
import { CustomerService } from '../services/customer.service';
import { CustomerNumberRangeService } from '../services/customerNumberRange.service';
import { getPagination } from '../shared/utils/pagination';
import { PriceList } from '../shared/types/enums';

const service = new CustomerService();
const rangeService = new CustomerNumberRangeService();

export class CustomerController {
  async getAll(req: Request, res: Response) {
    const pagination = getPagination(req);
    const { search, priceList, sellerId, zoneId, barrioId, isActive } = req.query as Record<
      string,
      string | undefined
    >;
    const result = await service.getAll(
      {
        search: search || undefined,
        priceList: priceList as PriceList | undefined,
        sellerId,
        zoneId,
        barrioId,
        isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined,
      },
      pagination,
      req.user
    );
    res.json({ status: 'success', data: result });
  }

  async getById(req: Request, res: Response) {
    res.json({ status: 'success', data: await service.getById(req.params.id, req.user) });
  }

  async getByNumber(req: Request, res: Response) {
    const customer = await service.getByNumber(Number(req.params.number), req.user);
    res.json({ status: 'success', data: customer });
  }

  async create(req: Request, res: Response) {
    const customer = await service.create(req.body, req.user!);
    res.status(201).json({ status: 'success', data: customer });
  }

  async update(req: Request, res: Response) {
    const customer = await service.update(req.params.id, req.body, req.user!);
    res.json({ status: 'success', data: customer });
  }

  // --- Rangos de numeración por vendedor ---
  async getRanges(_req: Request, res: Response) {
    res.json({ status: 'success', data: await rangeService.getAll() });
  }

  async createRange(req: Request, res: Response) {
    res.status(201).json({ status: 'success', data: await rangeService.create(req.body) });
  }

  async updateRange(req: Request, res: Response) {
    res.json({ status: 'success', data: await rangeService.update(req.params.id, req.body) });
  }

  async deleteRange(req: Request, res: Response) {
    await rangeService.delete(req.params.id);
    res.status(204).send();
  }
}
