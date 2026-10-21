import { apiBoundary } from "../../../shared/auth/http";
import { defineHandler } from "void";
import { listStaff, createStaff, requireStaffContext } from "../../../shared/auth/staff";
import { staffVenueHeader } from "../../../shared/auth/contracts";
import { readBody } from "../../../shared/auth/http";
import { createStaffSchema } from "../../../shared/validation/staff";
export const GET = defineHandler(
  apiBoundary(async (c) => c.json(await listStaff(c, c.req.header(staffVenueHeader)))),
);
export const POST = defineHandler(
  apiBoundary(async (c) => {
    const expectedVenueId = c.req.header(staffVenueHeader);
    await requireStaffContext(c, expectedVenueId);
    const body = await readBody(c, createStaffSchema);
    const created = await createStaff(c, body, expectedVenueId);
    return c.json(created, 201);
  }),
);
