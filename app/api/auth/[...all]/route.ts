import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

const off = () => Response.json({ error: "Вхід не налаштовано" }, { status: 404 });

export const { GET, POST } = auth ? toNextJsHandler(auth) : { GET: off, POST: off };
