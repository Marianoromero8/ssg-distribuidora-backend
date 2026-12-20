import { z } from 'zod';
import { StockMovementType } from '../shared/types/enums';

export const getStockMovementsQuerySchema = z.object({
  query: z
    .object({
      productId: z.string().uuid().optional(),
      type: z.nativeEnum(StockMovementType).optional(),
      dateFrom: z.coerce.date().optional(),
      dateTo: z.coerce.date().optional(),
    })
    .passthrough(),
});

// Merma / rotura: descuenta stock sin que cuente como venta ni deuda.
export const createShrinkageSchema = z.object({
  body: z.object({
    productId: z.string().uuid(),
    quantity: z.number().int().positive().max(1_000_000),
    note: z.string().trim().min(3).max(500),
  }),
});

// Recuento de inventario: fija el stock en un valor absoluto.
export const createAdjustmentSchema = z.object({
  body: z.object({
    productId: z.string().uuid(),
    newStock: z.number().int().min(0).max(1_000_000),
    note: z.string().trim().min(3).max(500),
  }),
});

export type CreateShrinkageDto = z.infer<typeof createShrinkageSchema>['body'];
export type CreateAdjustmentDto = z.infer<typeof createAdjustmentSchema>['body'];
