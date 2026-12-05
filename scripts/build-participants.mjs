import fs from "node:fs";
import path from "node:path";

const REQUIRED = [
  "referencia",
  "public_id",
  "numero_competidor",
  "nombre_completo",
  "correo",
  "modalidad",
  "nado_km",
  "ciclismo_km",
  "carrera_km",
  "meta_km",
  "activo",
];

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];

    if (c === '"') {
      if (quoted && next === '"') {
        field += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (c === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && next === "\n") i++;
      row.push(field);
      field = "";
      if (row.some(v => v.trim() !== "")) rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }

  if (field.length || row.length) {
    row.push(field);
    if (row.some(v => v.trim() !== "")) rows.push(row);
  }

  return rows;
}

function normalizeModality(value) {
  const v = String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[&]/g, "_")
    .replace(/[\s-]+/g, "_");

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
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`Fila ${rowNumber}: ${name} debe ser un número >= 0.`);
  }
  return n;
}

const csvPath = path.resolve("data/participants.csv");
const outPath = path.resolve("netlify/functions/_participants.mjs");

const raw = fs.readFileSync(csvPath, "utf8").replace(/^\uFEFF/, "");
const rows = parseCSV(raw);

if (rows.length < 2) throw new Error("El CSV no contiene participantes.");

const headers = rows[0].map(h => h.trim());
for (const col of REQUIRED) {
  if (!headers.includes(col)) throw new Error(`Falta la columna obligatoria "${col}".`);
}

const index = Object.fromEntries(headers.map((h, i) => [h, i]));
const seenRefs = new Set();
const seenPublicIds = new Set();
const seenNumbers = new Set();

const participants = rows.slice(1).map((r, i) => {
  const rowNumber = i + 2;
  const get = key => String(r[index[key]] ?? "").trim();

  const referencia = get("referencia");
  const publicId = get("public_id");
  const numero = get("numero_competidor").padStart(3, "0");
  const nombre = get("nombre_completo");
  const correo = get("correo").toLowerCase();
  const modalidad = normalizeModality(get("modalidad"));
  const tituloReto = headers.includes("titulo_reto")
    ? get("titulo_reto")
    : (headers.includes("nombre_reto") ? get("nombre_reto") : "");
  const activo = normalizeActive(get("activo"));

  if (!referencia || !publicId || !numero || !nombre || !correo) {
    throw new Error(`Fila ${rowNumber}: referencia, public_id, número, nombre y correo son obligatorios.`);
  }
  if (seenRefs.has(referencia)) throw new Error(`Referencia duplicada: ${referencia}`);
  if (seenPublicIds.has(publicId)) throw new Error(`public_id duplicado: ${publicId}`);
  if (seenNumbers.has(numero)) throw new Error(`Número de competidor duplicado: ${numero}`);

  seenRefs.add(referencia);
  seenPublicIds.add(publicId);
  seenNumbers.add(numero);

  const goals = {
    natacion: asNumber(get("nado_km"), "nado_km", rowNumber),
    ciclismo: asNumber(get("ciclismo_km"), "ciclismo_km", rowNumber),
    carrera: asNumber(get("carrera_km"), "carrera_km", rowNumber),
  };
  const meta = asNumber(get("meta_km"), "meta_km", rowNumber);
  const sum = goals.natacion + goals.ciclismo + goals.carrera;

  if (Math.abs(sum - meta) > 0.001) {
    throw new Error(
      `Fila ${rowNumber}: meta_km (${meta}) no coincide con nado+ciclismo+carrera (${sum}).`
    );
  }

  if (modalidad === "DUATLON" && goals.natacion !== 0) {
    throw new Error(`Fila ${rowNumber}: un DUATLON debe tener nado_km = 0.`);
  }
  if (modalidad === "SWIM_RUN" && goals.ciclismo !== 0) {
    throw new Error(`Fila ${rowNumber}: un SWIM_RUN debe tener ciclismo_km = 0.`);
  }
  if (modalidad === "BIKE" && (goals.natacion !== 0 || goals.carrera !== 0 || ![80,160,220].includes(goals.ciclismo))) {
    throw new Error(`Fila ${rowNumber}: BIKE debe usar ciclismo_km de 80, 160 o 220 y las demás disciplinas en 0.`);
  }
  if (modalidad === "RUN" && (goals.natacion !== 0 || goals.ciclismo !== 0 || ![21,42,84].includes(goals.carrera))) {
    throw new Error(`Fila ${rowNumber}: RUN debe usar carrera_km de 21, 42 o 84 y las demás disciplinas en 0.`);
  }

  return {
    referencia,
    public_id: publicId,
    numero_competidor: numero,
    nombre_completo: nombre,
    correo,
    modalidad,
    titulo_reto: tituloReto,
    metas: goals,
    meta_km: meta,
    activo,
  };
});

const output = `// Archivo generado automáticamente desde data/participants.csv\nexport const participants = ${JSON.stringify(participants, null, 2)};\n`;
fs.writeFileSync(outPath, output, "utf8");

console.log(`Participantes procesados: ${participants.length}`);
