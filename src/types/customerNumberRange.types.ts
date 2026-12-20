import { z } from 'zod';

const bounds = {
  sellerId: z.string().uuid(),
  rangeStart: z.number().int().positive().max(999_999_999),
  rangeEnd: z.number().int().positive().max(999_999_999),
};

export const createRangeSchema = z.object({ body: z.object(bounds) });

export const updateRangeSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    sellerId: bounds.sellerId.optional(),
    rangeStart: bounds.rangeStart.optional(),
    rangeEnd: bounds.rangeEnd.optional(),
  }),
});

export const rangeIdParamsSchema = z.object({ params: z.object({ id: z.string().uuid() }) });
