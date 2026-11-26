import { getParticipantDataset } from "./_participant-store.mjs";
import {
  json,
  sessionAdmin,
  getActivities,
  summarize,
  adminParticipantProfile,
} from "./_shared.mjs";

function lastActivity(activities) {
  if (!activities.length) return null;
  return activities.reduce((latest, a) => {
    const d = new Date(a.fecha || a.createdAt || 0);
    return !latest || d > new Date(latest.fecha || latest.createdAt || 0) ? a : latest;
  }, null);
}

export default async (req) => {
  if (req.method !== "GET") return json({ error: "Método no permitido." }, 405);

  try {
    const admin = await sessionAdmin(req);
    if (!admin) return json({ error: "Sesión de administrador no válida o expirada." }, 401);

    const dataset = await getParticipantDataset();
    const active = dataset.participants.filter(p => p.activo);
    const rows = await Promise.all(active.map(async p => {
      const activities = await getActivities(p.referencia);
      const summary = summarize(p, activities);
      const last = lastActivity(activities);
      let status = "SIN_INICIAR";
      if (summary.pct >= 100) status = "COMPLETADO";
      else if (activities.length > 0) status = "EN_PROGRESO";

      return {
        participant: adminParticipantProfile(p),
        summary,
        activity_count: activities.length,
        last_activity: last ? {
          fecha: last.fecha,
          disciplina: last.disciplina,
          km: last.km,
          createdAt: last.createdAt,
        } : null,
        status,
      };
    }));

    const totals = rows.reduce((acc, row) => {
      acc.total += 1;
      acc.km += row.summary.total;
      if (row.status === "COMPLETADO") acc.completed += 1;
      else if (row.status === "EN_PROGRESO") acc.in_progress += 1;
      else acc.not_started += 1;
      return acc;
    }, { total: 0, completed: 0, in_progress: 0, not_started: 0, km: 0 });

    totals.km = Math.round(totals.km * 100) / 100;
    totals.avg_progress = totals.total
      ? Math.round((rows.reduce((s, r) => s + r.summary.pct, 0) / totals.total) * 10) / 10
      : 0;

    return json({ totals, rows, generatedAt: new Date().toISOString(), participants_source: dataset.source, participants_updated_at: dataset.updatedAt, participants_count: dataset.count });
  } catch (error) {
    console.error("admin data error", error);
    return json({ error: "No fue posible cargar la administración." }, 500);
  }
};

export const config = { path: "/api/admin/data" };
