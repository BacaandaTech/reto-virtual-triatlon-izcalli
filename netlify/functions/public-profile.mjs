import { json, participantByPublicId, getActivities, summarize, getSupportMessages, modalityLabels, allowedByModality } from "./_shared.mjs";

export default async (req) => {
  if (req.method !== "GET") return json({ error: "Método no permitido." }, 405);
  try {
    const url = new URL(req.url);
    const publicId = String(url.searchParams.get("public_id") ?? "").trim();
    if (!publicId) return json({ error: "Perfil no encontrado." }, 404);
    const p = await participantByPublicId(publicId);
    if (!p) return json({ error: "Perfil no encontrado." }, 404);

    const [activities, messages] = await Promise.all([
      getActivities(p.referencia),
      getSupportMessages(p.referencia),
    ]);
    const summary = summarize(p, activities);
    const last = activities[0] || null;

    return json({
      participant: {
        public_id: p.public_id,
        numero_competidor: p.numero_competidor,
        nombre_completo: p.nombre_completo,
        modalidad: p.modalidad,
        modalidad_label: modalityLabels[p.modalidad],
        titulo_reto: p.titulo_reto || p.nombre_reto || "Reto de kilómetros",
        meta_km: p.meta_km,
        disciplinas_permitidas: allowedByModality[p.modalidad],
      },
      summary,
      activity_count: activities.length,
      last_activity: last ? { fecha: last.fecha, disciplina: last.disciplina, km: last.km } : null,
      messages: messages.map(m => ({ id: m.id, nombre: m.nombre, mensaje: m.mensaje, createdAt: m.createdAt })),
    });
  } catch (error) {
    console.error("public profile error", error);
    return json({ error: "No fue posible cargar este perfil." }, 500);
  }
};

export const config = { path: "/api/public/profile" };
