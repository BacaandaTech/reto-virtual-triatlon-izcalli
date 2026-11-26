import { getStore } from "@netlify/blobs";
import { participants } from "./_participants.mjs";
import { json, safeProfile } from "./_shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  try {
    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const numero = String(body.numero ?? "").trim().padStart(3, "0");

    if (!email || !numero) return json({ error: "Ingresa correo y número de competidor." }, 400);

    const participant = participants.find(
      p => p.activo && p.correo === email && p.numero_competidor === numero
    );

    if (!participant) {
      return json({ error: "No pudimos validar tus datos. Revisa el correo y número de competidor." }, 401);
    }

    const token = `${crypto.randomUUID()}-${crypto.randomUUID()}`;
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const sessions = getStore("reto-sessions");
    await sessions.setJSON(token, { referencia: participant.referencia, expiresAt });

    return json({ token, expiresAt, participant: safeProfile(participant) });
  } catch {
    return json({ error: "No fue posible iniciar sesión." }, 500);
  }
};

export const config = { path: "/api/login" };
