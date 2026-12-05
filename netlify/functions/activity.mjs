const CHALLENGE_DEADLINE = "2026-12-31";

import {
  json,
  sessionParticipant,
  getActivities,
  saveActivities,
  summarize,
  safeProfile,
  allowedByModality,
  disciplineLabels,
} from "./_shared.mjs";


function mexicoToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return false;

  const today = new Date();
  const localToday =
    `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`;

  return value <= localToday && value <= CHALLENGE_DEADLINE;
}

export default async (req) => {
  if (!["POST","PATCH"].includes(req.method)) return json({ error: "Método no permitido." }, 405);

  try {
    const participant = await sessionParticipant(req);
    if (!participant) return json({ error: "Sesión no válida o expirada." }, 401);

    if (mexicoToday() > CHALLENGE_DEADLINE) {
      return json({ error: "El reto cerró el 31 de diciembre de 2026. Ya no se aceptan cambios de actividades." }, 403);
    }

    const body = await req.json();
    const disciplina = String(body.disciplina ?? "").trim().toLowerCase();
    const km = Number(body.km);
    const fecha = String(body.fecha ?? "").trim();
    const confirmSwimmingKm = body.confirmSwimmingKm === true;

    const allowed = allowedByModality[participant.modalidad] || [];
    if (!allowed.includes(disciplina)) {
      return json({ error: "Esta disciplina no está permitida para tu modalidad." }, 400);
    }
    if (!Number.isFinite(km) || km <= 0 || km > 1000) {
      return json({ error: "Ingresa una distancia válida mayor a 0 km." }, 400);
    }
    if (disciplina === "natacion" && km >= 100 && !confirmSwimmingKm) {
      return json({
        error: "Los datos de entrada son en km, ¿estás seguro de enviar los datos correctos?",
        code: "CONFIRM_SWIMMING_KM"
      }, 409);
    }
    if (!validDate(fecha)) {
      return json({ error: "Ingresa una fecha válida hasta el 31 de diciembre de 2026." }, 400);
    }

    const current = await getActivities(participant.referencia);

    if (req.method === "PATCH") {
      const activityId = String(body.activity_id ?? "").trim();
      const index = current.findIndex(a => a.id === activityId);
      if (index < 0) return json({ error: "Actividad no encontrada." }, 404);
      const previous = current[index];
      const updatedActivity = {
        ...previous, fecha, disciplina, disciplina_label: disciplineLabels[disciplina],
        km: Math.round(km * 100) / 100, editedAt: new Date().toISOString(), editedBy: "participant"
      };
      const updated = [...current];
      updated[index] = updatedActivity;
      await saveActivities(participant.referencia, updated);
      return json({ ok:true, participant:safeProfile(participant), activity:updatedActivity, activities:updated, summary:summarize(participant,updated) });
    }

    const activity = {
      id: crypto.randomUUID(),
      referencia: participant.referencia,
      fecha,
      disciplina,
      disciplina_label: disciplineLabels[disciplina],
      km: Math.round(km * 100) / 100,
      createdAt: new Date().toISOString(),
    };

    const updated = [activity, ...current];

    await saveActivities(participant.referencia, updated);

    return json({
      ok: true,
      participant: safeProfile(participant),
      activity,
      activities: updated,
      summary: summarize(participant, updated),
    }, 201);
  } catch (error) {
    console.error("activity error", error);
    return json({ error: "No fue posible registrar la actividad." }, 500);
  }
};

export const config = { path: "/api/activity" };
