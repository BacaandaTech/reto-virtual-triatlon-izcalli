import { getStore } from "@netlify/blobs";
import { getParticipants } from "./_participant-store.mjs";

export const modalityLabels = {
  TRIATLON: "Triatlón",
  DUATLON: "Duatlón",
  SWIM_RUN: "Swim & Run",
  BIKE: "Ciclismo",
  RUN: "Carrera",
};

export const disciplineLabels = {
  natacion: "Natación",
  ciclismo: "Ciclismo",
  carrera: "Carrera",
};

export const allowedByModality = {
  TRIATLON: ["natacion", "ciclismo", "carrera"],
  DUATLON: ["ciclismo", "carrera"],
  SWIM_RUN: ["natacion", "carrera"],
  BIKE: ["ciclismo"],
  RUN: ["carrera"],
};

export function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "Pragma": "no-cache",
      "Expires": "0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function participantByRef(ref) {
  const participants = await getParticipants();
  return participants.find(p => p.referencia === ref && p.activo) ?? null;
}

export async function participantByPublicId(publicId) {
  const participants = await getParticipants();
  return participants.find(p => p.public_id === publicId && p.activo) ?? null;
}

export async function sessionParticipant(req) {
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;

  const sessions = getStore("reto-sessions");
  const session = await sessions.get(token, { type: "json", consistency: "strong" });

  if (!session || !session.referencia || !session.expiresAt) return null;
  if (Date.now() > new Date(session.expiresAt).getTime()) return null;

  return await participantByRef(session.referencia);
}

export async function getActivities(referencia) {
  const store = getStore("reto-activity-log");
  const data = await store.get(referencia, { type: "json", consistency: "strong" });

  const activities = Array.isArray(data?.activities) ? data.activities : [];
  return activities
    .filter(Boolean)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function saveActivities(referencia, activities) {
  const store = getStore("reto-activity-log");
  await store.setJSON(referencia, {
    referencia,
    updatedAt: new Date().toISOString(),
    activities,
  });
}

export function summarize(participant, activities) {
  const done = { natacion: 0, ciclismo: 0, carrera: 0 };

  for (const a of activities) {
    if (done[a.disciplina] !== undefined) {
      done[a.disciplina] += Number(a.km) || 0;
    }
  }

  for (const key of Object.keys(done)) {
    done[key] = Math.round(done[key] * 100) / 100;
  }

  const total = Math.round((done.natacion + done.ciclismo + done.carrera) * 100) / 100;
  const remaining = Math.max(0, Math.round((participant.meta_km - total) * 100) / 100);
  const pct = participant.meta_km > 0
    ? Math.min(100, Math.round((total / participant.meta_km) * 1000) / 10)
    : 100;

  const disciplines = {};
  for (const d of ["natacion", "ciclismo", "carrera"]) {
    const target = participant.metas[d] || 0;
    disciplines[d] = {
      objetivo: target,
      realizado: done[d],
      restante: Math.max(0, Math.round((target - done[d]) * 100) / 100),
      porcentaje: target > 0
        ? Math.min(100, Math.round((done[d] / target) * 1000) / 10)
        : 0,
    };
  }

  const allowed = allowedByModality[participant.modalidad] || [];
  const completed = allowed.length > 0 && allowed.every(d => {
    const target = Number(participant.metas[d] || 0);
    return target > 0 && done[d] + 1e-9 >= target;
  });
  const completedDisciplines = allowed.filter(d => {
    const target = Number(participant.metas[d] || 0);
    return target > 0 && done[d] + 1e-9 >= target;
  });

  return { total, remaining, pct, disciplines, completed, completed_disciplines: completedDisciplines };
}

export function safeProfile(participant) {
  return {
    referencia: participant.referencia,
    public_id: participant.public_id,
    numero_competidor: participant.numero_competidor,
    nombre_completo: participant.nombre_completo,
    modalidad: participant.modalidad,
    modalidad_label: modalityLabels[participant.modalidad],
    titulo_reto: participant.titulo_reto || participant.nombre_reto || "",
    nombre_reto: participant.titulo_reto || participant.nombre_reto || "",
    meta_km: participant.meta_km,
    metas: participant.metas,
    disciplinas_permitidas: allowedByModality[participant.modalidad],
  };
}


export async function getActiveNotices() {
  const store = getStore("reto-admin-notices");
  const data = await store.get("notices", { type: "json", consistency: "strong" });
  const notices = Array.isArray(data?.notices) ? data.notices : [];
  const now = Date.now();
  return notices.filter(n => {
    if (!n || n.active === false) return false;
    const start = n.startsAt ? new Date(n.startsAt).getTime() : -Infinity;
    const end = n.endsAt ? new Date(n.endsAt).getTime() : Infinity;
    return now >= start && now <= end;
  }).sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0));
}

export async function getAllNotices() {
  const store = getStore("reto-admin-notices");
  const data = await store.get("notices", { type: "json", consistency: "strong" });
  return Array.isArray(data?.notices) ? data.notices : [];
}

export async function saveNotices(notices) {
  const store = getStore("reto-admin-notices");
  await store.setJSON("notices", { notices, updatedAt: new Date().toISOString() });
}

export async function sessionAdmin(req) {
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;

  const sessions = getStore("reto-admin-sessions");
  const session = await sessions.get(token, { type: "json", consistency: "strong" });

  if (!session || !session.user || !session.expiresAt) return null;
  if (Date.now() > new Date(session.expiresAt).getTime()) return null;
  return session;
}

export function adminParticipantProfile(participant) {
  return {
    ...safeProfile(participant),
    correo: participant.correo,
    activo: participant.activo,
  };
}


export async function getSupportMessages(referencia, { includeHidden = false } = {}) {
  const store = getStore("reto-support-messages");
  const data = await store.get(referencia, { type: "json", consistency: "strong" });
  const messages = Array.isArray(data?.messages) ? data.messages : [];
  return messages
    .filter(Boolean)
    .filter(m => includeHidden || m.status !== "hidden")
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function saveSupportMessages(referencia, messages) {
  const store = getStore("reto-support-messages");
  await store.setJSON(referencia, {
    referencia,
    updatedAt: new Date().toISOString(),
    messages,
  });
}
