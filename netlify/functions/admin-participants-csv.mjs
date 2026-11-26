import { json, sessionAdmin } from "./_shared.mjs";
import { getParticipantDataset, parseAndValidateParticipantsCsv, saveParticipantsDataset } from "./_participant-store.mjs";

export default async (req) => {
  const admin = await sessionAdmin(req);
  if (!admin) return json({ error: "Sesión de administrador no válida o expirada." }, 401);
  try {
    if (req.method === "GET") {
      const dataset = await getParticipantDataset();
      return json({ source: dataset.source, updatedAt: dataset.updatedAt, count: dataset.count });
    }
    if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
    const body = await req.json().catch(()=>({}));
    const csv = String(body.csv ?? "");
    const parsed = await parseAndValidateParticipantsCsv(csv);
    const saved = await saveParticipantsDataset(parsed.participants, parsed.rawCsv);
    return json({ ok: true, count: saved.count, updatedAt: saved.updatedAt, warnings: parsed.warnings.slice(0,50) });
  } catch (error) {
    console.error("participants csv error", error);
    return json({ error: error?.message || "No fue posible actualizar participantes." }, 400);
  }
};
export const config = { path: "/api/admin/participants-csv" };
