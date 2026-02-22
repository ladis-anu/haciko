import { z } from 'zod';

export const watchdogCriteriaSchema = z
  .object({
    animalType: z.enum(['dog', 'cat', 'bird', 'other']).optional(),
    breedId: z.number().int().positive().optional(),
    districtId: z.number().int().positive().optional(),
    regionId: z.number().int().positive().optional(),
    gender: z.enum(['male', 'female', 'unknown']).optional(),
    size: z.enum(['tiny', 'small', 'medium', 'large']).optional(),
    colorCodes: z.array(z.string().trim().min(1)).max(5).optional(),
  })
  .strict();

export const watchdogCreateSchema = z
  .object({
    isActive: z.boolean().optional(),
    minMatchScore: z.number().int().min(0).max(100).default(75),
    criteria: watchdogCriteriaSchema.default({}),
    name: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const watchdogPatchSchema = z
  .object({
    isActive: z.boolean().optional(),
    minMatchScore: z.number().int().min(0).max(100).optional(),
    criteria: watchdogCriteriaSchema.optional(),
    name: z.string().trim().min(1).max(120).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided.',
  });

export type WatchdogCriteriaInput = z.infer<typeof watchdogCriteriaSchema>;
export type WatchdogCreateInput = z.infer<typeof watchdogCreateSchema>;
export type WatchdogPatchInput = z.infer<typeof watchdogPatchSchema>;
