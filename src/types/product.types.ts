import { z } from 'zod';
import { ContentUnit } from '../shared/types/enums';

// Peso promedio por pieza de un pesable, en kg (hasta gramos).
const weight = z
  .number()
  .positive()
  .max(1000)
  .refine((n) => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6, {
    message: 'El peso admite hasta 3 decimales (gramos)',
  });

export const createProductSchema = z.object({
  body: z.object({
    productName: z.string().min(1).max(200),
    productImage: z.string().url().optional().nullable(),
    brandId: z.string().uuid(),
    categoryId: z.string().uuid(),
    priceGastronomicos: z.number().positive(),
    priceMercados: z.number().positive(),
    costPrice: z.number().positive().nullable().optional(),
    contentValue: z.number().positive(),
    contentUnit: z.nativeEnum(ContentUnit),
    packQuantity: z.number().int().positive(),
    stock: z.number().int().min(0).optional(),
    pfStock: z.number().int().min(0).optional(),
    isFeatured: z.boolean().optional(),
    isWeighable: z.boolean().optional(),
    avgWeightKg: weight.nullable().optional(),
  }),
});

export const updateProductSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    productName: z.string().min(1).max(200).optional(),
    productImage: z.string().url().optional().nullable(),
    brandId: z.string().uuid().optional(),
    categoryId: z.string().uuid().optional(),
    priceGastronomicos: z.number().positive().optional(),
    priceMercados: z.number().positive().optional(),
    costPrice: z.number().positive().nullable().optional(), // null = borrar el costo
    contentValue: z.number().positive().optional(),
    contentUnit: z.nativeEnum(ContentUnit).optional(),
    packQuantity: z.number().int().positive().optional(),
    stock: z.number().int().min(0).optional(),
    pfStock: z.number().int().min(0).optional(),
    available: z.boolean().optional(),
    isFeatured: z.boolean().optional(),
    isPuntoFiesta: z.boolean().optional(),
    isWeighable: z.boolean().optional(),
    avgWeightKg: weight.nullable().optional(), // null = borrar el promedio
  }),
});

export const getProductsQuerySchema = z.object({
  query: z
    .object({
      categoryId: z.string().uuid().optional(),
      brandId: z.string().uuid().optional(),
      isFeatured: z.enum(['true', 'false']).optional(),
    })
    .passthrough(),
});

export const getProductsAdminQuerySchema = z.object({
  query: z
    .object({
      categoryId: z.string().uuid().optional(),
      brandId: z.string().uuid().optional(),
      isFeatured: z.enum(['true', 'false']).optional(),
      available: z.enum(['true', 'false']).optional(),
      isPuntoFiesta: z.enum(['true', 'false']).optional(),
    })
    .passthrough(),
});

export type CreateProductDto = z.infer<typeof createProductSchema>['body'];
export type UpdateProductDto = z.infer<typeof updateProductSchema>['body'];

export const productPriceHistorySchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});
