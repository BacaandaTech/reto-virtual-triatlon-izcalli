import { getStore } from "@netlify/blobs";
import { json, sessionAdmin } from "./_shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  try {
    const auth = req.headers.get("authorization") || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    const admin = await sessionAdmin(req);
    if (admin && token) {
      const sessions = getStore("reto-admin-sessions");
      await sessions.delete(token);
    }
    return json({ ok: true });
  } catch {
    return json({ ok: true });
  }
};

export const config = { path: "/api/admin/logout" };
