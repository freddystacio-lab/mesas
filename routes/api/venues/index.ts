import { apiBoundary } from "../../../shared/auth/http";
import { defineHandler } from "void";
import { authenticated, memberships } from "../../../shared/auth/session";
export const GET = defineHandler(
  apiBoundary(async (c) => {
    const state = authenticated(c);
    return c.json(await memberships(c, state.user.id));
  }),
);
