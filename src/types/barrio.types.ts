import { z } from 'zod';
import { DayOfWeek, ScheduleRole } from '../shared/types/enums';

const name = z.string().trim().min(2, 'El nombre debe tener al menos 2 letras').max(100);

export const getBarriosQuerySchema = z.object({
  query: z
    .object({
      zoneId: z.string().uuid().optional(),
      isActive: z.enum(['true', 'false']).optional(),
    })
    .passthrough(),
});

export const createBarrioSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ name }).strict(),
});

export const updateBarrioSchema = z.object({
  params: z.object({ barrioId: z.string().uuid() }),
  body: z
    .object({
      name: name.optional(),
      // Mover el barrio a otra zona (sus clientes pasan a la zona nueva).
      zoneId: z.string().uuid().optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
});

export const barrioIdParamsSchema = z.object({
  params: z.object({ barrioId: z.string().uuid() }),
});

// Una celda de la grilla semanal: las zonas de una persona en un día, como
// vendedor (preventa) o repartidor (entrega). Reemplaza lo que había.
export const setGridCellSchema = z.object({
  body: z
    .object({
      userId: z.string().uuid(),
      dayOfWeek: z.nativeEnum(DayOfWeek),
      assignmentType: z.nativeEnum(ScheduleRole),
      zoneIds: z.array(z.string().uuid()).max(50),
    })
    .strict(),
});

export type CreateBarrioDto = z.infer<typeof createBarrioSchema>['body'];
export type UpdateBarrioDto = z.infer<typeof updateBarrioSchema>['body'];
export type SetGridCellDto = z.infer<typeof setGridCellSchema>['body'];
