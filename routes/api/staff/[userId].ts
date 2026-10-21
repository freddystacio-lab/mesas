import { apiBoundary } from "../../../shared/auth/http";
import { defineHandler } from "void";
import * as v from "valibot";
import { staffVenueHeader } from "../../../shared/auth/contracts";
import { updateStaff, requireStaffContext } from "../../../shared/auth/staff";
import { fail, readBody } from "../../../shared/auth/http";
import { updateStaffSchema } from "../../../shared/validation/staff";
import { idSchema } from "../../../shared/validation/venues";
export const PATCH = defineHandler(
  apiBoundary(async (c) => {
    const expectedVenueId = c.req.header(staffVenueHeader);
    await requireStaffContext(c, expectedVenueId);
    const parsed = v.safeParse(idSchema, c.req.param("userId"));
    if (!parsed.success) fail(400, "INVALID_INPUT", "Identificador inválido.");
    return c.json(
      await updateStaff(c, parsed.output, await readBody(c, updateStaffSchema), expectedVenueId),
    );
  }),
);
