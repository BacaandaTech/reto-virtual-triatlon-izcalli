import { json, sessionParticipant, getActivities, summarize, safeProfile } from "./_shared.mjs";

export default async (req) => {
  if (req.method !== "GET") return json({ error: "Método no permitido." }, 405);

  try {
    const participant = await sessionParticipant(req);
    if (!participant) return json({ error: "Sesión no válida o expirada." }, 401);

    const activities = await getActivities(participant.referencia);

    return json({
      participant: safeProfile(participant),
      summary: summarize(participant, activities),
      activities,
    });
  } catch (error) {
    console.error("me error", error);
    return json({ error: "No fue posible cargar tu avance." }, 500);
  }
};

export const config = { path: "/api/me" };
