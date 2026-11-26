import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";
import { json, participantByPublicId, getSupportMessages, saveSupportMessages } from "./_shared.mjs";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 3;

function clean(value, max) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}
function clientIp(req) {
  return req.headers.get("x-nf-client-connection-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
}
function rateKey(req, publicId) {
  return crypto.createHash("sha256").update(`${clientIp(req)}|${publicId}`).digest("hex");
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    if (clean(body.website, 200)) return json({ ok: true }); // honeypot

    const publicId = clean(body.public_id, 120);
    const participant = await participantByPublicId(publicId);
    if (!participant) return json({ error: "Perfil no encontrado." }, 404);

    const nombre = clean(body.nombre, 40) || "Alguien que te apoya";
    const mensaje = clean(body.mensaje, 220);
    if (mensaje.length < 3) return json({ error: "Escribe un mensaje de al menos 3 caracteres." }, 400);

    const rateStore = getStore("reto-support-rate-limit");
    const key = rateKey(req, publicId);
    const rate = await rateStore.get(key, { type: "json", consistency: "strong" });
    const now = Date.now();
    const recent = Array.isArray(rate?.timestamps) ? rate.timestamps.filter(t => now - Number(t) < WINDOW_MS) : [];
    if (recent.length >= MAX_PER_WINDOW) return json({ error: "Has enviado varios mensajes. Intenta de nuevo en unos minutos." }, 429);
    recent.push(now);
    await rateStore.setJSON(key, { timestamps: recent, updatedAt: new Date().toISOString() });

    const messages = await getSupportMessages(participant.referencia, { includeHidden: true });
    const item = {
      id: crypto.randomUUID(),
      nombre,
      mensaje,
      status: "visible",
      createdAt: new Date().toISOString(),
    };
    messages.unshift(item);
    await saveSupportMessages(participant.referencia, messages.slice(0, 500));
    return json({ ok: true, message: { id: item.id, nombre: item.nombre, mensaje: item.mensaje, createdAt: item.createdAt } }, 201);
  } catch (error) {
    console.error("support message error", error);
    return json({ error: "No fue posible guardar tu mensaje." }, 500);
  }
};

export const config = { path: "/api/public/support" };
