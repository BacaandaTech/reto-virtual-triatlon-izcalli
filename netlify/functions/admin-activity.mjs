import {
  json,
  sessionAdmin,
  participantByRef,
  getActivities,
  saveActivities,
  summarize,
  adminParticipantProfile,
  allowedByModality,
  disciplineLabels,
} from "./_shared.mjs";

const CHALLENGE_DEADLINE = "2026-12-31";

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && value <= CHALLENGE_DEADLINE;
}

export default async (req) => {
  if (!["PATCH","DELETE"].includes(req.method)) return json({ error: "Método no permitido." }, 405);

  try {
    const admin = await sessionAdmin(req);
    if (!admin) return json({ error: "Sesión de administrador no válida o expirada." }, 401);

    const body = await req.json();
    const referencia = String(body.referencia ?? "").trim();
    const activityId = String(body.activity_id ?? "").trim();
    const disciplina = String(body.disciplina ?? "").trim().toLowerCase();
    const fecha = String(body.fecha ?? "").trim();
    const km = Number(body.km);

    if (!referencia || !activityId) return json({ error: "Actividad no válida." }, 400);

    const participant = await participantByRef(referencia);
    if (!participant) return json({ error: "Participante no encontrado." }, 404);

    const activities = await getActivities(referencia);
    const index = activities.findIndex(a => a.id === activityId);
    if (index < 0) return json({ error: "Actividad no encontrada." }, 404);

    if (req.method === "DELETE") {
      const deleted = activities[index];
      const updated = activities.filter(a => a.id !== activityId);
      await saveActivities(referencia, updated);
      return json({ ok:true, deleted, activities:updated, summary:summarize(participant,updated) });
    }

    const allowed = allowedByModality[participant.modalidad] || [];
    if (!allowed.includes(disciplina)) {
      return json({ error: "Esta disciplina no corresponde a la modalidad del participante." }, 400);
    }
    if (!Number.isFinite(km) || km <= 0 || km > 1000) {
      return json({ error: "Ingresa una distancia válida mayor a 0 km." }, 400);
    }
    if (!validDate(fecha)) {
      return json({ error: "Ingresa una fecha válida hasta el 31 de diciembre de 2026." }, 400);
    }

    const previous = activities[index];
    const updatedActivity = {
      ...previous,
      fecha,
      disciplina,
      disciplina_label: disciplineLabels[disciplina],
      km: Math.round(km * 100) / 100,
      editedAt: new Date().toISOString(),
    };

    const updated = [...activities];
    updated[index] = updatedActivity;
    await saveActivities(referencia, updated);

    return json({
      ok: true,
      participant: adminParticipantProfile(participant),
      activity: updatedActivity,
      activities: updated,
      summary: summarize(participant, updated),
    });
  } catch (error) {
    console.error("admin activity error", error);
    return json({ error: "No fue posible actualizar la actividad." }, 500);
  }
};

export const config = { path: "/api/admin/activity" };
