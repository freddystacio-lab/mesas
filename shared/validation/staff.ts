import * as v from "valibot";
import { roles } from "../auth/contracts";
import { emailSchema, passwordSchema } from "./auth";
import { idSchema } from "./venues";
export const expectedStaffVenueSchema = idSchema;
export const createStaffSchema = v.variant("mode", [
  v.strictObject({
    mode: v.literal("create"),
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80)),
    email: emailSchema,
    password: passwordSchema,
    role: v.picklist(roles),
  }),
  v.strictObject({ mode: v.literal("link"), email: emailSchema, role: v.picklist(roles) }),
]);
export const updateStaffSchema = v.pipe(
  v.strictObject({ role: v.optional(v.picklist(roles)), active: v.optional(v.boolean()) }),
  v.check((body) => body.role !== undefined || body.active !== undefined),
);
