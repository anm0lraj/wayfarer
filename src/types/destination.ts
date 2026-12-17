import { z } from 'zod'
import { destinationCategorySchema, geoPointSchema, idSchema, moneySchema, timestampsSchema } from './common'
import { autoPhotoSchema } from './placePhoto'

export const destinationSchema = z
  .object({
    id: idSchema,
    name: z.string(),
    country: z.string(),
    region: z.string().optional(),
    location: geoPointSchema,
    timezone: z.string(),
    currency: z.string().length(3),
    heroImage: z.string(),
    overview: z.string(),
    bestTimeToVisit: z.string(),
    estimatedDailyBudget: moneySchema,
    tags: z.array(destinationCategorySchema),
    travelTips: z.array(z.string()),
  })
  .merge(timestampsSchema)
export type Destination = z.infer<typeof destinationSchema>

/** Ids of cities picked outside the built-in guide start with this, so they never clash with a catalogue id. */
export const CUSTOM_DESTINATION_PREFIX = 'cd-'
export const isCustomDestinationId = (id: string | undefined): id is string => !!id && id.startsWith(CUSTOM_DESTINATION_PREFIX)

/**
 * A city the traveller chose that is not in the built-in guide (found by place search). It is stored on the trip
 * (`trip.customDestinations`) and copied onto its published page, so it syncs, is shared and copied with the trip, and
 * needs no catalogue record. Screens see it as a `Destination` through `customToDestination` (`lib/customDestinations.ts`).
 */
export const customDestinationSchema = z.object({
  id: z.string().regex(/^cd-[a-z0-9-]{1,80}$/),
  name: z.string().trim().min(1).max(100),
  region: z.string().max(100).optional(),
  country: z.string().trim().min(1).max(100),
  location: geoPointSchema,
  timezone: z.string().min(1).max(64),
  /** The cover photo search for this city: searched once, like a custom stop's photo. */
  autoPhoto: autoPhotoSchema.optional(),
})
export type CustomDestination = z.infer<typeof customDestinationSchema>
