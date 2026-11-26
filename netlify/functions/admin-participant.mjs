import { json, sessionAdmin, participantByRef, getActivities, summarize, adminParticipantProfile, getSupportMessages } from "./_shared.mjs";

export default async (req) => {
  if (req.method !== "GET") return json({ error: "Método no permitido." }, 405);

  try {
    const admin = await sessionAdmin(req);
    if (!admin) return json({ error: "Sesión de administrador no válida o expirada." }, 401);

    const url = new URL(req.url);
    const referencia = String(url.searchParams.get("referencia") ?? "").trim();
    if (!referencia) return json({ error: "Referencia requerida." }, 400);

    const participant = await participantByRef(referencia);
    if (!participant) return json({ error: "Participante no encontrado." }, 404);

    const [activities, messages] = await Promise.all([getActivities(referencia), getSupportMessages(referencia, { includeHidden: true })]);
    return json({
      participant: adminParticipantProfile(participant),
      summary: summarize(participant, activities),
      activities,
      messages,
    });
  } catch (error) {
    console.error("admin participant error", error);
    return json({ error: "No fue posible cargar el participante." }, 500);
  }
};

export const config = { path: "/api/admin/participant" };
