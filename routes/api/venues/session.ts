import { apiBoundary } from "../../../shared/auth/http";
import { defineHandler } from "void";
import { sessionContext } from "../../../shared/auth/session";
export const GET = defineHandler(apiBoundary(async (c) => c.json(await sessionContext(c))));
