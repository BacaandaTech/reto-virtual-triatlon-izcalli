import { getStore } from "@netlify/blobs";
import { participants as fallbackParticipants } from "./_participants.mjs";

const STORE_NAME = "reto-participants-data";
const STORE_KEY = "current";

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '"') {
      if (quoted && next === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (c === "," && !quoted) {
      row.push(field); field = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && next === "\n") i++;
      row.push(field); field = "";
      if (row.some(v => v.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field.length || row.length) {
    row.push(field);
    if (row.some(v => v.trim() !== "")) rows.push(row);
  }
  if (quoted) throw new Error("El CSV contiene comillas sin cerrar.");
  return rows;
}

function normalizeModality(value) {
  const v = String(value ?? "").trim().toLowerCase().normalize("NFD")
    .replace(/\p{Diacritic}/gu, "").replace(/[&]/g, "_").replace(/[\s-]+/g, "_");
  if (["triatlon", "triathlon"].includes(v)) return "TRIATLON";
  if (["duatlon", "duathlon"].includes(v)) return "DUATLON";
  if (["swim_run", "swimandrun", "swim_run_"].includes(v)) return "SWIM_RUN";
  if (["bike", "ciclismo", "cycling"].includes(v)) return "BIKE";
  if (["run", "carrera", "running"].includes(v)) return "RUN";
  throw new Error(`Modalidad no reconocida: "${value}"`);
}
function normalizeActive(value) {
  const v = String(value ?? "").trim().toLowerCase();
  return ["true", "1", "si", "sí", "yes", "y"].includes(v);
}
function asNumber(value, name, rowNumber) {
  const n = Number(String(value ?? "").trim().replace(",", "."));
  if (!Number.isFinite(n) || n < 0) throw new Error(`Fila ${rowNumber}: ${name} debe ser un número >= 0.`);
  return n;
}

export async function getParticipantDataset() {
  try {
    const store = getStore(STORE_NAME);
    const data = await store.get(STORE_KEY, { type: "json", consistency: "strong" });
    if (Array.isArray(data?.participants) && data.participants.length) {
      return {
        participants: data.participants,
        source: "blobs",
        updatedAt: data.updatedAt || null,
        count: data.participants.length,
        rawCsv: data.rawCsv || null,
      };
    }
  } catch (error) {
    console.warn("participants blob fallback", error);
  }
  return { participants: fallbackParticipants, source: "repo", updatedAt: null, count: fallbackParticipants.length, rawCsv: null };
}

export async function getParticipants() {
  return (await getParticipantDataset()).participants;
}

export async function parseAndValidateParticipantsCsv(rawText) {
  const raw = String(rawText ?? "").replace(/^\uFEFF/, "");
  if (!raw.trim()) throw new Error("El archivo CSV está vacío.");
  if (raw.length > 2_000_000) throw new Error("El CSV es demasiado grande. El límite es 2 MB.");

  const rows = parseCSV(raw);
  if (rows.length < 2) throw new Error("El CSV no contiene participantes.");
  const headers = rows[0].map(h => h.trim());
  const required = ["referencia","numero_competidor","nombre_completo","correo","modalidad","nado_km","ciclismo_km","carrera_km","meta_km","activo"];
  for (const col of required) if (!headers.includes(col)) throw new Error(`Falta la columna obligatoria "${col}".`);
  if (!headers.includes("titulo_reto") && !headers.includes("nombre_reto")) throw new Error('Falta la columna "titulo_reto".');

  const index = Object.fromEntries(headers.map((h,i)=>[h,i]));
  const existing = await getParticipants();
  const existingByRef = new Map(existing.map(p => [p.referencia, p]));
  const seenRefs = new Set(), seenPublicIds = new Set(), seenNumbers = new Set();
  const warnings = [];

  const participants = rows.slice(1).map((r,i) => {
    const rowNumber = i + 2;
    const get = key => String(r[index[key]] ?? "").trim();
    const referencia = get("referencia");
    const numero = get("numero_competidor").padStart(3,"0");
    const nombre = get("nombre_completo");
    const correo = get("correo").toLowerCase();
    const modalidad = normalizeModality(get("modalidad"));
    const tituloReto = headers.includes("titulo_reto") ? get("titulo_reto") : get("nombre_reto");
    const activo = normalizeActive(get("activo"));
    let publicId = headers.includes("public_id") ? get("public_id") : "";
    if (!publicId && existingByRef.get(referencia)?.public_id) {
      publicId = existingByRef.get(referencia).public_id;
      warnings.push(`Fila ${rowNumber}: se conservó el public_id existente de ${referencia}.`);
    }
    if (!referencia || !numero || !nombre || !correo) throw new Error(`Fila ${rowNumber}: referencia, número, nombre y correo son obligatorios.`);
    if (!publicId) throw new Error(`Fila ${rowNumber}: falta public_id para ${referencia}.`);
    if (seenRefs.has(referencia)) throw new Error(`Referencia duplicada: ${referencia}`);
    if (seenPublicIds.has(publicId)) throw new Error(`public_id duplicado: ${publicId}`);
    if (seenNumbers.has(numero)) throw new Error(`Número de competidor duplicado: ${numero}`);
    seenRefs.add(referencia); seenPublicIds.add(publicId); seenNumbers.add(numero);

    const metas = {
      natacion: asNumber(get("nado_km"), "nado_km", rowNumber),
      ciclismo: asNumber(get("ciclismo_km"), "ciclismo_km", rowNumber),
      carrera: asNumber(get("carrera_km"), "carrera_km", rowNumber),
    };
    const meta = asNumber(get("meta_km"), "meta_km", rowNumber);
    const sum = metas.natacion + metas.ciclismo + metas.carrera;
    if (Math.abs(sum-meta) > 0.001) throw new Error(`Fila ${rowNumber}: meta_km (${meta}) no coincide con nado+ciclismo+carrera (${sum}).`);
    if (modalidad === "DUATLON" && metas.natacion !== 0) throw new Error(`Fila ${rowNumber}: un DUATLON debe tener nado_km = 0.`);
    if (modalidad === "SWIM_RUN" && metas.ciclismo !== 0) throw new Error(`Fila ${rowNumber}: un SWIM_RUN debe tener ciclismo_km = 0.`);
    if (modalidad === "BIKE" && (metas.natacion !== 0 || metas.carrera !== 0 || ![80,160,220].includes(metas.ciclismo))) throw new Error(`Fila ${rowNumber}: BIKE debe usar ciclismo_km de 80, 160 o 220 y las demás disciplinas en 0.`);
    if (modalidad === "RUN" && (metas.natacion !== 0 || metas.ciclismo !== 0 || ![21,42,84].includes(metas.carrera))) throw new Error(`Fila ${rowNumber}: RUN debe usar carrera_km de 21, 42 o 84 y las demás disciplinas en 0.`);
    return { referencia, public_id: publicId, numero_competidor: numero, nombre_completo: nombre, correo, modalidad, titulo_reto: tituloReto, metas, meta_km: meta, activo };
  });
  return { participants, warnings, rawCsv: raw };
}

export async function saveParticipantsDataset(participants, rawCsv) {
  const store = getStore(STORE_NAME);
  const updatedAt = new Date().toISOString();
  await store.setJSON(STORE_KEY, { participants, rawCsv, updatedAt, count: participants.length });
  return { updatedAt, count: participants.length };
}
