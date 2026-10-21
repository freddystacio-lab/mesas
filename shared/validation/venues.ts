import * as v from "valibot";
export const idSchema = v.pipe(
  v.string(),
  v.minLength(1),
  v.maxLength(128),
  v.regex(/^[a-zA-Z0-9_-]+$/),
);
export const activeVenueSchema = v.strictObject({ venueId: idSchema });
