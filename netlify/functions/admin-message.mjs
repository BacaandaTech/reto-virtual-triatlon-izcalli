import { json, sessionAdmin, participantByRef, getSupportMessages, saveSupportMessages } from "./_shared.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  try {
    const admin = await sessionAdmin(req);
    if (!admin) return json({ error: "Sesión de administrador no válida o expirada." }, 401);
    const body = await req.json().catch(() => ({}));
    const referencia = String(body.referencia ?? "").trim();
    const messageId = String(body.message_id ?? "").trim();
    const action = String(body.action ?? "").trim();
    const p = await participantByRef(referencia);
    if (!p || !messageId || !["hide", "show", "delete"].includes(action)) return json({ error: "Solicitud inválida." }, 400);

    let messages = await getSupportMessages(referencia, { includeHidden: true });
    const idx = messages.findIndex(m => m.id === messageId);
    if (idx < 0) return json({ error: "Mensaje no encontrado." }, 404);
    if (action === "delete") messages.splice(idx, 1);
    else messages[idx] = { ...messages[idx], status: action === "hide" ? "hidden" : "visible", moderatedAt: new Date().toISOString() };
    await saveSupportMessages(referencia, messages);
    return json({ ok: true });
  } catch (error) {
    console.error("admin message error", error);
    return json({ error: "No fue posible actualizar el mensaje." }, 500);
  }
};

export const config = { path: "/api/admin/message" };
