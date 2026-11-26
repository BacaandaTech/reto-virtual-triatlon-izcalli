import { json, sessionParticipant, getActivities, summarize, safeProfile, getSupportMessages } from "./_shared.mjs";

export default async (req) => {
  if (req.method !== "GET") return json({ error: "Método no permitido." }, 405);
  try {
    const participant = await sessionParticipant(req);
    if (!participant) return json({ error: "Sesión no válida o expirada." }, 401);
    const [activities, messages] = await Promise.all([
      getActivities(participant.referencia),
      getSupportMessages(participant.referencia),
    ]);
    const supportMessage = messages.length ? messages[Math.floor(Math.random()*messages.length)] : null;
    return json({
      participant: safeProfile(participant),
      summary: summarize(participant, activities),
      activities,
      support_message: supportMessage ? { nombre: supportMessage.nombre, mensaje: supportMessage.mensaje } : null,
      support_message_count: messages.length,
    });
  } catch (error) {
    console.error("me error", error);
    return json({ error: "No fue posible cargar tu avance." }, 500);
  }
};
export const config = { path: "/api/me" };
