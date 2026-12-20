import { Request, Response } from 'express';
import { BarrioService } from '../services/barrio.service';
import { ZoneGridService } from '../services/zoneGrid.service';

const service = new BarrioService();
const gridService = new ZoneGridService();

export class BarrioController {
  async getAll(req: Request, res: Response) {
    const { zoneId, isActive } = req.query as Record<string, string | undefined>;
    const barrios = await service.getAll({
      zoneId,
      isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined,
    });
    res.json({ status: 'success', data: barrios });
  }

  async create(req: Request, res: Response) {
    const barrio = await service.create(req.params.id, req.body);
    res.status(201).json({ status: 'success', data: barrio });
  }

  async update(req: Request, res: Response) {
    const barrio = await service.update(req.params.barrioId, req.body);
    res.json({ status: 'success', data: barrio });
  }

  async delete(req: Request, res: Response) {
    await service.delete(req.params.barrioId);
    res.status(204).send();
  }

  async getGrid(_req: Request, res: Response) {
    const grid = await gridService.getGrid();
    res.json({ status: 'success', data: grid });
  }

  async setGridCell(req: Request, res: Response) {
    const cell = await gridService.setCell(req.body);
    res.json({ status: 'success', data: cell });
  }
}
