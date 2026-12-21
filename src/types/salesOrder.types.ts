import { z } from 'zod';
import { SalesOrderStatus } from '../shared/types/enums';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (AAAA-MM-DD)');

const item = z
  .object({
    productId: z.string().uuid(),
    quantity: z.number().int('La cantidad debe ser un número entero').min(1).max(100_000),
    // Descuento manual del renglón, en %, con hasta 2 decimales.
    discountPercent: z
      .number()
      .min(0)
      .max(100)
      .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, {
        message: 'El descuento admite hasta 2 decimales',
      })
      .optional(),
  })
  .strict();

const items = z
  .array(item)
  .min(1, 'El pedido debe tener al menos un producto')
  .max(200)
  .refine((list) => new Set(list.map((i) => i.productId)).size === list.length, {
    message: 'Hay productos repetidos: cargá cada producto una sola vez',
  });

const notes = z.string().trim().max(500).nullable().optional();

export const createSalesOrderSchema = z.object({
  body: z
    .object({
      customerId: z.string().uuid(),
      // Solo ADMIN: por defecto, el vendedor habitual del cliente.
      sellerId: z.string().uuid().optional(),
      // Solo ADMIN: por defecto, mañana (domingo → lunes).
      deliveryDate: isoDate.optional(),
      notes,
      items,
    })
    .strict(),
});

export const updateSalesOrderSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z
    .object({
      sellerId: z.string().uuid().optional(),
      deliveryDate: isoDate.optional(),
      notes,
      items: items.optional(),
    })
    .strict()
    .refine((b) => Object.keys(b).length > 0, { message: 'No hay cambios para guardar' }),
});

export const cancelSalesOrderSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ reason: z.string().trim().max(300).optional() }).strict(),
});

export const salesOrderIdParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export const getSalesOrdersQuerySchema = z.object({
  query: z
    .object({
      deliveryDate: isoDate.optional(),
      dateFrom: isoDate.optional(),
      dateTo: isoDate.optional(),
      sellerId: z.string().uuid().optional(),
      customerId: z.string().uuid().optional(),
      status: z.nativeEnum(SalesOrderStatus).optional(),
      search: z.string().trim().max(100).optional(),
    })
    .passthrough(),
});

// Peso real de un renglón pesable, en kg con hasta 3 decimales (gramos); null = borrarlo.
const weightKg = z
  .number()
  .positive('El peso tiene que ser mayor a 0')
  .max(1000)
  .refine((n) => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6, {
    message: 'El peso admite hasta 3 decimales (gramos)',
  })
  .nullable();

export const setWeightsSchema = z.object({
  body: z
    .object({
      items: z
        .array(z.object({ itemId: z.string().uuid(), weightKg }).strict())
        .min(1)
        .max(500)
        .refine((list) => new Set(list.map((i) => i.itemId)).size === list.length, {
          message: 'Hay renglones repetidos',
        }),
    })
    .strict(),
});

export const weighablesQuerySchema = z.object({
  query: z.object({ deliveryDate: isoDate }).passthrough(),
});

export type SalesOrderItemDto = z.infer<typeof item>;
export type CreateSalesOrderDto = z.infer<typeof createSalesOrderSchema>['body'];
export type UpdateSalesOrderDto = z.infer<typeof updateSalesOrderSchema>['body'];
