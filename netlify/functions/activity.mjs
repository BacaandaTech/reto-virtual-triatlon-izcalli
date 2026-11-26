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

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return false;

  const today = new Date();
  const localToday =
    `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`;

  return value <= localToday;
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  try {
    const participant = await sessionParticipant(req);
    if (!participant) return json({ error: "Sesión no válida o expirada." }, 401);

    const body = await req.json();
    const disciplina = String(body.disciplina ?? "").trim().toLowerCase();
    const km = Number(body.km);
    const fecha = String(body.fecha ?? "").trim();

    const allowed = allowedByModality[participant.modalidad] || [];
    if (!allowed.includes(disciplina)) {
      return json({ error: "Esta disciplina no está permitida para tu modalidad." }, 400);
    }
    if (!Number.isFinite(km) || km <= 0 || km > 1000) {
      return json({ error: "Ingresa una distancia válida mayor a 0 km." }, 400);
    }
    if (!validDate(fecha)) {
      return json({ error: "Ingresa una fecha válida que no sea futura." }, 400);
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

    const current = await getActivities(participant.referencia);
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
