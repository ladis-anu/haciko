import { z } from 'zod';

import { RESCUE_STATION_REGION_KEYS } from '#shared/types/RescueStation';

const rescueStationRegionKeySchema = z.enum(RESCUE_STATION_REGION_KEYS);

const optionalText = z.string().trim().min(1).max(5000).optional();
const optionalUrl = z.string().trim().url().max(500).optional();

export const rescueStationPhotoInputSchema = z
  .object({
    alt: z.string().trim().max(500).optional(),
    image_url: z.string().trim().url().max(1000),
    sort_order: z.number().int().min(0).max(1000).optional(),
    thumb_url: z.string().trim().url().max(1000).optional(),
  })
  .strict();

export const rescueStationRegistrationSchema = z
  .object({
    address: z.string().trim().min(1).max(2000),
    coverage_area: optionalText,
    cover_image_url: optionalUrl,
    email: z.string().trim().email().max(320),
    map_label: z.string().trim().max(1000).optional(),
    map_lat: z.number().min(-90).max(90).optional(),
    map_lng: z.number().min(-180).max(180).optional(),
    moderation_note: z.string().trim().max(2000).optional(),
    name: z.string().trim().min(1).max(200),
    phone: z.string().trim().min(1).max(100),
    region_key: rescueStationRegionKeySchema,
    source_region_label: z.string().trim().max(200).optional(),
    source_url: optionalUrl,
    station_type: z.string().trim().max(500).optional(),
    submitted_by_email: z.string().trim().email().max(320).optional(),
    submitted_by_name: z.string().trim().max(200).optional(),
    submitted_by_phone: z.string().trim().max(100).optional(),
    website_url: optionalUrl,
  })
  .strict();

export const rescueStationAdminCreateSchema = z
  .object({
    address: z.string().trim().max(2000).optional(),
    approved_at: z.string().datetime().nullable().optional(),
    approved_by_user_id: z.string().uuid().nullable().optional(),
    coverage_area: optionalText,
    cover_image_url: optionalUrl,
    email: z.string().trim().email().max(320).optional(),
    map_label: z.string().trim().max(1000).optional(),
    map_lat: z.number().min(-90).max(90).optional(),
    map_lng: z.number().min(-180).max(180).optional(),
    moderation_note: z.string().trim().max(2000).optional(),
    name: z.string().trim().min(1).max(200),
    phone: z.string().trim().max(100).optional(),
    photos: z.array(rescueStationPhotoInputSchema).max(50).optional(),
    region_key: rescueStationRegionKeySchema,
    slug: z.string().trim().min(1).max(200).optional(),
    source_region_label: z.string().trim().max(200).optional(),
    source_url: optionalUrl,
    station_type: z.string().trim().max(500).optional(),
    status: z.enum(['pending', 'approved', 'rejected']).optional(),
    website_url: optionalUrl,
  })
  .strict();

export const rescueStationAdminPatchSchema = rescueStationAdminCreateSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided.',
  });

export const rescueStationStatusSchema = z.enum(['pending', 'approved', 'rejected']);

export const rescueStationListQuerySchema = z
  .object({
    region: rescueStationRegionKeySchema.optional(),
  })
  .strict();

export const rescueStationAdminListQuerySchema = z
  .object({
    status: rescueStationStatusSchema.optional(),
  })
  .strict();

export type RescueStationRegistrationInput = z.infer<typeof rescueStationRegistrationSchema>;
export type RescueStationAdminCreateInput = z.infer<typeof rescueStationAdminCreateSchema>;
export type RescueStationAdminPatchInput = z.infer<typeof rescueStationAdminPatchSchema>;
