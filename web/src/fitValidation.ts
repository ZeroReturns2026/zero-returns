import { z } from 'zod';
import { areas, ratings, shapes } from './fit';
const part = z.enum(['less', 'right', 'more']).optional();
export const preferenceSchema = z
  .object({ shape: z.enum(shapes).optional(), area: z.enum(areas).optional() })
  .strict();
export const reviewSchema = z
  .object({
    overall: z.enum(ratings).optional(),
    again: z.enum(['Yes', 'No', 'Unsure']).optional(),
    chest: part,
    shoulders: part,
    waist: part,
    sleeves: part,
    length: part,
  })
  .strict();
