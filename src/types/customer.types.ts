import { z } from 'zod';
import { PriceList } from '../shared/types/enums';

// Strings vacíos del formulario se guardan como null.
const optionalText = (max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(max).nullable().optional()
  );

const cuitField = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
  z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, '').length === 11, 'El CUIT/CUIL debe tener 11 dígitos')
    .nullable()
    .optional()
);

const dniField = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
  z
    .string()
    .trim()
    .refine((v) => /^\d{7,8}$/.test(v.replace(/\D/g, '')), 'El DNI debe tener 7 u 8 dígitos')
    .nullable()
    .optional()
);

const emailField = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
  z.string().trim().email('Email inválido').max(200).nullable().optional()
);

const customerFields = {
  businessName: z.string().trim().min(2).max(200),
  contactName: optionalText(200),
  cuit: cuitField,
  dni: dniField,
  phone: optionalText(50),
  email: emailField,
  address: optionalText(300),
  priceList: z.nativeEnum(PriceList),
  creditLimit: z.number().min(0).max(1_000_000_000).nullable().optional(),
  sellerId: z.string().uuid().nullable().optional(),
  notes: optionalText(2000),
  // Solo ADMIN: confirmar un alta/edición pese a coincidir teléfono, email o dirección.
  force: z.boolean().optional(),
};

export const createCustomerSchema = z.object({
  body: z
    .object({
      ...customerFields,
      // Spec 6.1: el barrio es obligatorio para dar de alta un cliente.
      barrioId: z.string({ required_error: 'Elegí el barrio del cliente' }).uuid(),
      // Solo ADMIN: cargar el N° de cliente a mano (ej. al migrar clientes existentes).
      customerNumber: z.number().int().positive().max(999_999_999).optional(),
    })
    .refine((b) => !!b.cuit || !!b.dni, {
      message: 'Es obligatorio el CUIT/CUIL o, en su defecto, el DNI',
      path: ['cuit'],
    }),
});

export const updateCustomerSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z
    .object({
      businessName: customerFields.businessName.optional(),
      contactName: customerFields.contactName,
      cuit: customerFields.cuit,
      dni: customerFields.dni,
      phone: customerFields.phone,
      email: customerFields.email,
      address: customerFields.address,
      priceList: customerFields.priceList.optional(),
      creditLimit: customerFields.creditLimit,
      sellerId: customerFields.sellerId,
      // Se puede cambiar, no quitar.
      barrioId: z.string().uuid().optional(),
      notes: customerFields.notes,
      isActive: z.boolean().optional(),
      force: customerFields.force,
    })
    .strict(),
});

export const getCustomersQuerySchema = z.object({
  query: z
    .object({
      search: z.string().trim().max(100).optional(),
      priceList: z.nativeEnum(PriceList).optional(),
      sellerId: z.string().uuid().optional(),
      zoneId: z.string().uuid().optional(),
      barrioId: z.string().uuid().optional(),
      isActive: z.enum(['true', 'false']).optional(),
    })
    .passthrough(),
});

export const customerIdParamsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});

export const customerNumberParamsSchema = z.object({
  params: z.object({ number: z.coerce.number().int().positive() }),
});

export type CreateCustomerDto = z.infer<typeof createCustomerSchema>['body'];
export type UpdateCustomerDto = z.infer<typeof updateCustomerSchema>['body'];
