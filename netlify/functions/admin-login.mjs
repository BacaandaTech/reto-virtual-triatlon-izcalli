import { getStore } from "@netlify/blobs";
import { json } from "./_shared.mjs";

function safeEqual(a, b) {
  const aa = new TextEncoder().encode(String(a ?? ""));
  const bb = new TextEncoder().encode(String(b ?? ""));
  if (aa.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < aa.length; i++) diff |= aa[i] ^ bb[i];
  return diff === 0;
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  try {
    const configuredUser = process.env.ADMIN_USER;
    const configuredPassword = process.env.ADMIN_PASSWORD;
    if (!configuredUser || !configuredPassword) {
      return json({ error: "El acceso de administrador aún no está configurado en Netlify." }, 503);
    }

    const body = await req.json();
    const user = String(body.user ?? "").trim();
    const password = String(body.password ?? "");

    if (!safeEqual(user, configuredUser) || !safeEqual(password, configuredPassword)) {
      return json({ error: "Usuario o contraseña incorrectos." }, 401);
    }

    const token = `${crypto.randomUUID()}-${crypto.randomUUID()}`;
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
    const sessions = getStore("reto-admin-sessions");
    await sessions.setJSON(token, { user, expiresAt, createdAt: new Date().toISOString() });

    return json({ token, expiresAt, user });
  } catch (error) {
    console.error("admin login error", error);
    return json({ error: "No fue posible iniciar sesión." }, 500);
  }
};

export const config = { path: "/api/admin/login" };
