const $ = (id) => document.getElementById(id);
const loginView = $("login-view");
const appView = $("app-view");
const dashboardView = $("dashboard-view");
const shareView = $("share-view");
const loginForm = $("login-form");
const dialog = $("activity-dialog");
const activityForm = $("activity-form");
const tokenKey = "retoVirtualToken";
const CHALLENGE_DEADLINE = "2026-12-31";
const CHALLENGE_DEADLINE_LABEL = "31 de diciembre de 2026";

const disciplineMeta = {
  natacion: { label: "Natación", icon: "/assets/icon-natacion.png", color: "#0064a9" },
  ciclismo: { label: "Ciclismo", icon: "/assets/icon-ciclismo.png", color: "#4fa121" },
  carrera: { label: "Carrera", icon: "/assets/icon-carrera.png", color: "#ef2559" },
};

let state = null;

function authHeaders() {
  const token = localStorage.getItem(tokenKey);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function fmt(n) {
  return Number(n || 0).toLocaleString("es-MX", { maximumFractionDigits: 2 });
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

function deadlineReached() {
  return today() > CHALLENGE_DEADLINE;
}

function maxActivityDate() {
  return today() < CHALLENGE_DEADLINE ? today() : CHALLENGE_DEADLINE;
}

function firstName(full) {
  return String(full || "").trim().split(/\s+/)[0] || "Atleta";
}


function challengeTitle(participant = state?.participant) {
  return participant?.titulo_reto || participant?.nombre_reto || "Reto de kilómetros";
}

function daysUntilDeadline() {
  const todayDate = new Date(`${today()}T00:00:00`);
  const deadlineDate = new Date(`${CHALLENGE_DEADLINE}T00:00:00`);
  return Math.ceil((deadlineDate - todayDate) / 86400000);
}

function daysRemainingCopy(goalDone = false) {
  if (goalDone) return "¡Ya completaste tu reto!";
  const days = daysUntilDeadline();
  if (days > 1) return `Te faltan ${days} días para completar tu reto.`;
  if (days === 1) return "Te falta 1 día para completar tu reto.";
  if (days === 0) return "Hoy es el último día para completar tu reto.";
  return `El reto cerró el ${CHALLENGE_DEADLINE_LABEL}.`;
}

function activitySummary() {
  const activities = state?.activities || [];
  const counts = { natacion: 0, ciclismo: 0, carrera: 0 };
  for (const a of activities) {
    if (counts[a.disciplina] !== undefined) counts[a.disciplina] += 1;
  }
  return {
    total: activities.length,
    byDiscipline: counts,
  };
}


function waitForImages(root) {
  const imgs = [...root.querySelectorAll("img")];
  return Promise.all(imgs.map(img => {
    if (img.complete && img.naturalWidth > 0) return Promise.resolve();
    return new Promise(resolve => {
      const done = () => resolve();
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    });
  }));
}

function updateSharePreviewScale() {
  const stage = $("share-preview-stage");
  const card = $("share-card");
  if (!stage || !card) return;

  const available = Math.max(280, stage.parentElement.clientWidth || stage.clientWidth || 320);
  const scale = Math.min(available / 1080, 1);
  stage.style.height = `${1350 * scale}px`;
  card.style.setProperty("--share-scale", String(scale));
}

function showToast(text) {
  const t = $("toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 3000);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== "/api/login") logout(false);
    throw new Error(data.error || "Ocurrió un error.");
  }
  return data;
}

async function login(email, numero) {
  const data = await api("/api/login", {
    method: "POST",
    body: JSON.stringify({ email, numero }),
  });
  localStorage.setItem(tokenKey, data.token);
  await loadDashboard();
}

function logout(reload = true) {
  localStorage.removeItem(tokenKey);
  state = null;
  appView.classList.add("hidden");
  loginView.classList.remove("hidden");
  if (reload) location.reload();
}

async function loadDashboard() {
  const data = await api("/api/me");
  state = data;
  loginView.classList.add("hidden");
  appView.classList.remove("hidden");
  showDashboard();
  render();
}

function showDashboard() {
  dashboardView.classList.remove("hidden");
  shareView.classList.add("hidden");
}

function showShareView() {
  renderShareCard();
  dashboardView.classList.add("hidden");
  shareView.classList.remove("hidden");
  requestAnimationFrame(updateSharePreviewScale);
}

function render() {
  const p = state.participant;
  const s = state.summary;

  $("athlete-number").textContent = `#${p.numero_competidor}`;
  $("athlete-modality").textContent = p.modalidad_label;
  $("athlete-name").textContent = firstName(p.nombre_completo);
  const challenge = $("challenge-name");
  if (challenge) challenge.textContent = challengeTitle(p);

  const supportHighlight = $("support-highlight");
  if (supportHighlight) {
    const support = state.support_message;
    const supportLabel = $("support-highlight-label");
    const supportMessage = $("support-highlight-message");
    const supportAuthor = $("support-highlight-author");
    const supportShare = $("share-support-profile");

    supportHighlight.classList.remove("hidden");
    if (support) {
      if (supportLabel) supportLabel.textContent = "💬 ALGUIEN TE ESTÁ APOYANDO";
      if (supportMessage) supportMessage.textContent = `“${support.mensaje}”`;
      if (supportAuthor) supportAuthor.textContent = `— ${support.nombre}`;
      if (supportShare) supportShare.classList.add("hidden");
    } else {
      if (supportLabel) supportLabel.textContent = "💬 RECIBE MENSAJES DE APOYO";
      if (supportMessage) supportMessage.textContent = "Comparte tu perfil público para que te escriban mensajes de apoyo.";
      if (supportAuthor) supportAuthor.textContent = "";
      if (supportShare) supportShare.classList.toggle("hidden", !p.public_id);
    }
  }

  const noticesWrap = $("participant-notices");
  if (noticesWrap) {
    const notices = Array.isArray(state.notices) ? state.notices : [];
    noticesWrap.innerHTML = notices.map(n => `
      <article class="participant-notice ${n.level === "important" ? "important" : ""}">
        <strong>${n.title}</strong><span>${n.message}</span>
      </article>`).join("");
    noticesWrap.classList.toggle("hidden", !notices.length);
  }

  const badgesWrap = $("achievement-badges");
  if (badgesWrap) {
    const badges = [];
    if (s.pct >= 25) badges.push("25% · Ya arrancaste");
    if (s.pct >= 50) badges.push("50% · Mitad del camino");
    if (s.pct >= 75) badges.push("75% · Recta final");
    for (const key of p.disciplinas_permitidas || []) {
      if ((s.disciplines[key]?.porcentaje || 0) >= 100) badges.push(`${disciplineMeta[key].label} · Meta cumplida`);
    }
    if (s.completed) badges.push("FINISHER · Reto completo");
    badgesWrap.innerHTML = badges.map(b => `<span class="achievement-badge">${b}</span>`).join("");
    badgesWrap.classList.toggle("hidden", !badges.length);
  }

  const deadlineBadge = $("deadline-badge");
  const goalDone = s.completed === true;
  const daysCopy = $("days-remaining-copy");
  if (daysCopy) daysCopy.textContent = daysRemainingCopy(goalDone);
  if (deadlineBadge) {
    const closed = deadlineReached();
    deadlineBadge.textContent = closed
      ? `Reto cerrado · Fecha límite: ${CHALLENGE_DEADLINE_LABEL}`
      : `Fecha límite: ${CHALLENGE_DEADLINE_LABEL}`;
    deadlineBadge.classList.toggle("closed", closed);
  }
  const addActivityButton = $("open-activity");
  if (addActivityButton) {
    addActivityButton.disabled = deadlineReached();
    addActivityButton.textContent = deadlineReached() ? "Reto finalizado" : "+ Registrar actividad";
  }

  $("total-km").textContent = fmt(s.total);
  $("goal-km").textContent = `${fmt(p.meta_km)} km`;
  $("remaining-km").textContent = fmt(s.remaining);
  $("percent").textContent = `${fmt(s.pct)}% completado`;
  $("total-progress").style.width = `${s.pct}%`;

  $("goal-message").textContent = goalDone ? "¡Meta completada!" : "Sigue sumando";
  $("motivation").textContent =
    goalDone ? "¡Lo lograste! Tu constancia te llevó hasta la meta." :
    s.pct >= 75 ? "Ya estás muy cerca. Sigue empujando." :
    s.pct >= 40 ? "Buen ritmo. Cada sesión cuenta." :
    "Cada kilómetro te acerca a la meta.";

  const finisherActions = $("finisher-actions");
  if (finisherActions) finisherActions.classList.toggle("hidden", !goalDone);

  const publicProfileButton = $("open-public-profile");
  if (publicProfileButton) publicProfileButton.classList.toggle("hidden", !p.public_id);

  renderDisciplines();
  renderHistory();
  renderDisciplineOptions();
  renderShareCard();
  requestAnimationFrame(updateSharePreviewScale);
}

function renderDisciplines() {
  const grid = $("discipline-grid");
  grid.innerHTML = "";
  const allowed = new Set(state.participant.disciplinas_permitidas);

  for (const key of ["natacion", "ciclismo", "carrera"]) {
    const d = state.summary.disciplines[key];
    const meta = disciplineMeta[key];
    const enabled = allowed.has(key);
    const card = document.createElement("article");
    card.className = `discipline-card ${key} ${enabled ? "" : "disabled"}`;
    card.innerHTML = `
      <div class="discipline-icon"><img src="${meta.icon}" alt="${meta.label}"></div>
      <h3>${meta.label}</h3>
      <div class="discipline-stat">${fmt(d.realizado)} <small>/ ${fmt(d.objetivo)} km</small></div>
      <div class="mini-track"><div class="mini-fill" style="width:${d.porcentaje}%"></div></div>
      <div class="meta-note">${enabled ? `Faltan ${fmt(d.restante)} km` : "No aplica a tu modalidad"}</div>
    `;
    grid.appendChild(card);
  }
}

function renderHistory() {
  const list = $("history");
  const empty = $("empty-history");
  const activities = state.activities || [];
  $("activity-count").textContent = `${activities.length} ${activities.length === 1 ? "actividad" : "actividades"}`;

  if (!activities.length) {
    list.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }

  empty.classList.add("hidden");
  list.innerHTML = activities.map(a => {
    const meta = disciplineMeta[a.disciplina] || { icon:"", label:a.disciplina_label || a.disciplina };
    const date = new Date(`${a.fecha}T12:00:00`);
    const dateText = date.toLocaleDateString("es-MX",{day:"numeric",month:"short",year:"numeric"});
    return `
      <article class="history-item">
        <div class="history-icon">${meta.icon ? `<img src="${meta.icon}" alt="${meta.label}">` : ""}</div>
        <div><h3>${meta.label}</h3><p>${dateText}</p></div>
        <div class="history-km">+${fmt(a.km)} km</div>
        <button class="history-edit activity-self-edit" data-activity-id="${a.id}" type="button">Editar</button>
      </article>`;
  }).join("");
}

function renderDisciplineOptions() {
  const wrap = $("discipline-options");
  wrap.innerHTML = "";
  for (const key of state.participant.disciplinas_permitidas) {
    const meta = disciplineMeta[key];
    const label = document.createElement("label");
    label.className = "choice";
    label.innerHTML = `
      <input type="radio" name="disciplina" value="${key}" required>
      <span><img src="${meta.icon}" alt="${meta.label}">${meta.label}</span>`;
    wrap.appendChild(label);
  }
  const first = wrap.querySelector("input");
  if (first) first.checked = true;
}

function renderShareCard() {
  if (!state) return;
  const p = state.participant;
  const s = state.summary;

  $("share-challenge-name").textContent = challengeTitle(p);
  $("share-athlete-name").textContent = p.nombre_completo;
  $("share-athlete-number").textContent = `#${p.numero_competidor}`;
  $("share-athlete-modality").textContent = p.modalidad_label;
  $("share-total-km").textContent = fmt(s.total);
  $("share-goal-km").textContent = `${fmt(p.meta_km)} km`;
  $("share-percent").textContent = fmt(s.pct);
  $("share-progress-fill").style.width = `${s.pct}%`;

  const wrap = $("share-discipline-grid");
  wrap.innerHTML = "";
  for (const key of p.disciplinas_permitidas) {
    const meta = disciplineMeta[key];
    const d = s.disciplines[key];
    const el = document.createElement("div");
    el.className = `share-discipline-card ${key}`;
    el.innerHTML = `
      <div class="icon"><img src="${meta.icon}" alt="${meta.label}"></div>
      <div class="label">${meta.label}</div>
      <div class="value">${fmt(d.realizado)} <small>/ ${fmt(d.objetivo)} km</small></div>`;
    wrap.appendChild(el);
  }
}

function openDialog() {
  if (deadlineReached()) {
    showToast(`El reto cerró el ${CHALLENGE_DEADLINE_LABEL}.`);
    return;
  }
  $("activity-error").textContent = "";
  $("activity-km").value = "";
  $("activity-date").value = maxActivityDate();
  $("activity-date").max = maxActivityDate();
  dialog.showModal();
}


function openSelfActivityEdit(id) {
  const a = (state.activities || []).find(x => x.id === id);
  if (!a) return showToast("Actividad no encontrada.");
  $("self-edit-activity-id").value = a.id;
  $("self-edit-km").value = a.km;
  $("self-edit-date").value = a.fecha;
  $("self-edit-date").max = maxActivityDate();
  const select = $("self-edit-discipline");
  select.innerHTML = (state.participant.disciplinas_permitidas || []).map(k => `<option value="${k}">${disciplineMeta[k].label}</option>`).join("");
  select.value = a.disciplina;
  $("self-edit-error").textContent = "";
  $("self-edit-dialog").showModal();
}

async function saveSelfActivityEdit(e) {
  e.preventDefault();
  const btn = e.currentTarget.querySelector('button[type="submit"]');
  const disciplina = $("self-edit-discipline").value;
  const km = Number($("self-edit-km").value);
  let confirmSwimmingKm = false;
  if (disciplina === "natacion" && km >= 100) {
    confirmSwimmingKm = window.confirm("Los datos de entrada son en km, ¿estás seguro de enviar los datos correctos?");
    if (!confirmSwimmingKm) return;
  }
  btn.disabled = true;
  $("self-edit-error").textContent = "";
  try {
    const data = await api("/api/activity", { method:"PATCH", body:JSON.stringify({
      activity_id:$("self-edit-activity-id").value, disciplina, km, fecha:$("self-edit-date").value, confirmSwimmingKm
    })});
    state = { ...state, participant:data.participant || state.participant, summary:data.summary, activities:data.activities || state.activities };
    $("self-edit-dialog").close();
    render();
    showToast("Actividad actualizada.");
  } catch (err) { $("self-edit-error").textContent = err.message; }
  finally { btn.disabled = false; }
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function fillRoundRect(ctx, x, y, w, h, r, fillStyle) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

function strokeRoundRect(ctx, x, y, w, h, r, strokeStyle, lineWidth = 1) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();
}

function drawText(ctx, text, x, y, options = {}) {
  const {
    size = 24,
    weight = 700,
    color = '#fff',
    align = 'left',
    baseline = 'alphabetic',
    maxWidth = undefined,
    letterSpacing = 0,
    fontStyle = 'normal',
    family = 'Inter, Arial, sans-serif'
  } = options;
  ctx.save();
  ctx.font = `${fontStyle} ${weight} ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (!letterSpacing || typeof ctx.letterSpacing !== 'string') {
    if (maxWidth) ctx.fillText(text, x, y, maxWidth); else ctx.fillText(text, x, y);
  } else {
    ctx.letterSpacing = `${letterSpacing}px`;
    if (maxWidth) ctx.fillText(text, x, y, maxWidth); else ctx.fillText(text, x, y);
  }
  ctx.restore();
}

function fitText(ctx, text, maxWidth, startSize, weight = 900) {
  let size = startSize;
  while (size > 26) {
    ctx.font = `normal ${weight} ${size}px Inter, Arial, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  return size;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}


async function renderFinisherCanvas() {
  if (!state) throw new Error('Sin datos para compartir.');
  const p = state.participant;
  const s = state.summary;

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const [bgImage, logoMain, logoRayo, sponsors, swimIcon, bikeIcon, runIcon, medal] = await Promise.all([
    loadImage('/assets/finisher-bg.png'),
    loadImage('/assets/logo-izcalli-full.webp'),
    loadImage('/assets/logo-rayo-bike-white.png'),
    loadImage('/assets/patrocinadores-tt.png'),
    loadImage('/assets/icon-natacion.png'),
    loadImage('/assets/icon-ciclismo.png'),
    loadImage('/assets/icon-carrera.png'),
    loadImage('/assets/medalla-finisher.png'),
  ]);

  const icons = { natacion: swimIcon, ciclismo: bikeIcon, carrera: runIcon };
  const colors = { natacion: '#0064a9', ciclismo: '#4fa121', carrera: '#ef2559' };

  ctx.clearRect(0, 0, 1080, 1350);

  const coverScale = Math.max(1080 / bgImage.width, 1350 / bgImage.height);
  const bgW = bgImage.width * coverScale;
  const bgH = bgImage.height * coverScale;
  ctx.drawImage(bgImage, (1080 - bgW) / 2, (1350 - bgH) / 2, bgW, bgH);

  const veil = ctx.createLinearGradient(0, 0, 1080, 1350);
  veil.addColorStop(0, 'rgba(28,0,9,0.07)');
  veil.addColorStop(0.55, 'rgba(20,0,8,0.15)');
  veil.addColorStop(1, 'rgba(8,0,5,0.25)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, 1080, 1350);

  // Top logos row: Izcalli + separator + Rayo Bike.
  ctx.drawImage(logoMain, 56, 42, 200, 200);
  ctx.strokeStyle = 'rgba(255,255,255,0.58)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(278, 60); ctx.lineTo(278, 196); ctx.stroke();
  ctx.drawImage(logoRayo, 298, 70, 195, 84);

  // Finisher headline.
  drawText(ctx, 'FINISHER', 92, 286, { size: 90, weight: 900, color: '#fff', fontStyle: 'italic' });
  drawText(ctx, 'TRIATLÓN IZCALLI 2026', 110, 323, { size: 24, weight: 600, color: '#fff', letterSpacing: 4 });
  ctx.fillStyle = '#0064a9'; ctx.fillRect(110, 346, 128, 8);
  ctx.fillStyle = '#4fa121'; ctx.fillRect(238, 346, 128, 8);
  ctx.fillStyle = '#ef2559'; ctx.fillRect(366, 346, 128, 8);

  // Medal on right with preserved aspect ratio.
  const medalMaxW = 510;
  const medalMaxH = 750;
  const medalScale = Math.min(medalMaxW / medal.width, medalMaxH / medal.height);
  const medalW = medal.width * medalScale;
  const medalH = medal.height * medalScale;
  const medalX = 1080 - medalW - 20;
  const medalY = -26;
  ctx.drawImage(medal, medalX, medalY, medalW, medalH);

  // Athlete name and badges.
  const athleteNameSize = fitText(ctx, p.nombre_completo, 570, 70, 900);
  drawText(ctx, p.nombre_completo, 48, 450, { size: athleteNameSize, weight: 900, color: '#fff' });
  fillRoundRect(ctx, 48, 476, 128, 58, 28, '#ef2559');
  drawText(ctx, `#${p.numero_competidor}`, 112, 516, { size: 29, weight: 900, color: '#fff', align: 'center' });
  fillRoundRect(ctx, 194, 476, 172, 58, 28, 'rgba(26,61,12,0.55)');
  strokeRoundRect(ctx, 194, 476, 172, 58, 28, '#7dff2b', 2);
  drawText(ctx, p.modalidad_label, 280, 516, { size: 28, weight: 800, color: '#fff', align: 'center' });
  const retoFront = String(challengeTitle(p) || '').toUpperCase();
  const retoSize = fitText(ctx, retoFront, 220, 34, 800);
  drawText(ctx, retoFront, 392, 516, { size: retoSize, weight: 800, color: '#fff' });

  // Completion message.
  ctx.save();
  ctx.translate(56, 585);
  ctx.rotate(-0.02);
  ctx.fillStyle = '#7dff2b';
  ctx.fillRect(0, -30, 16, 50);
  drawText(ctx, '¡Reto completado!', 34, 0, { size: 42, weight: 900, color: '#fff', fontStyle: 'italic' });
  ctx.restore();
  drawText(ctx, 'Has alcanzado tu meta', 92, 626, { size: 27, weight: 600, color: '#fff' });

  // Accumulated result box.
  fillRoundRect(ctx, 48, 704, 618, 146, 30, 'rgba(74,0,20,0.25)');
  strokeRoundRect(ctx, 48, 704, 618, 146, 30, 'rgba(255,255,255,0.38)', 2);
  drawText(ctx, 'TOTAL ACUMULADO', 78, 746, { size: 22, weight: 800, color: '#fff', letterSpacing: 3 });
  drawText(ctx, fmt(s.total), 78, 824, { size: 78, weight: 900, color: '#7dff2b' });
  drawText(ctx, 'km', 252, 824, { size: 42, weight: 800, color: '#fff' });
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(380, 730); ctx.lineTo(380, 826); ctx.stroke();
  fillRoundRect(ctx, 414, 734, 62, 62, 31, '#7dff2b');
  drawText(ctx, '✓', 445, 779, { size: 38, weight: 900, color: '#25510d', align: 'center' });
  drawText(ctx, '100%', 488, 786, { size: 54, weight: 900, color: '#7dff2b' });
  drawText(ctx, 'COMPLETADO', 490, 820, { size: 18, weight: 800, color: '#fff', letterSpacing: 2 });

  // Discipline summary.
  const cols = [170, 520, 870];
  const order = ['natacion', 'ciclismo', 'carrera'];
  const yIcon = 905;
  const yLabel = 985;
  const yValue = 1040;
  for (let i = 0; i < order.length; i++) {
    const key = order[i];
    const d = s.disciplines[key];
    const x = cols[i];
    ctx.drawImage(icons[key], x - 34, yIcon - 34, 68, 68);
    ctx.fillStyle = colors[key];
    ctx.fillRect(x - 70, yIcon + 45, 140, 8);
    drawText(ctx, disciplineMeta[key].label.toUpperCase(), x, yLabel, { size: 24, weight: 800, color: '#fff', align: 'center', letterSpacing: 3 });
    drawText(ctx, `${fmt(d.realizado)} km`, x, yValue, { size: 42, weight: 900, color: '#fff', align: 'center' });
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(345, 885); ctx.lineTo(345, 1045); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(695, 885); ctx.lineTo(695, 1045); ctx.stroke();

  // Footer divider and sponsor row only.
  ctx.strokeStyle = 'rgba(255,255,255,0.70)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(48, 1132); ctx.lineTo(1032, 1132); ctx.stroke();
  drawText(ctx, 'CON EL APOYO DE', 540, 1182, { size: 22, weight: 800, color: '#fff', align: 'center', letterSpacing: 4 });
  const sponsorMaxW = 1030;
  const sponsorMaxH = 114;
  const ratio = Math.min(sponsorMaxW / sponsors.width, sponsorMaxH / sponsors.height);
  const sw = sponsors.width * ratio;
  const sh = sponsors.height * ratio;
  const sx = (1080 - sw) / 2;
  const sy = 1210 + (100 - sh) / 2;
  ctx.drawImage(sponsors, sx, sy, sw, sh);

  return canvas;
}

async function renderShareCanvas() {
  if (!state) throw new Error('Sin datos para compartir.');
  const p = state.participant;
  const s = state.summary;

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const [logoMain, logoRayo, sponsors, swimIcon, bikeIcon, runIcon] = await Promise.all([
    loadImage('/assets/logo-izcalli-full.webp'),
    loadImage('/assets/logo-rayo-bike-white.png'),
    loadImage('/assets/patrocinadores-tt.png'),
    loadImage('/assets/icon-natacion.png'),
    loadImage('/assets/icon-ciclismo.png'),
    loadImage('/assets/icon-carrera.png'),
  ]);
  const icons = { natacion: swimIcon, ciclismo: bikeIcon, carrera: runIcon };

  // base background
  ctx.clearRect(0, 0, 1080, 1350);
  roundRectPath(ctx, 0, 0, 1080, 1350, 34);
  ctx.save();
  ctx.clip();

  const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
  bg.addColorStop(0, '#551527');
  bg.addColorStop(0.28, '#240914');
  bg.addColorStop(0.70, '#0b0713');
  bg.addColorStop(1, '#08060c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1350);

  // glows
  const glow1 = ctx.createRadialGradient(120, 110, 20, 120, 110, 420);
  glow1.addColorStop(0, 'rgba(239,37,89,0.18)');
  glow1.addColorStop(1, 'rgba(239,37,89,0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, 1080, 1350);
  const glow2 = ctx.createRadialGradient(930, 1110, 20, 930, 1110, 380);
  glow2.addColorStop(0, 'rgba(0,100,169,0.10)');
  glow2.addColorStop(1, 'rgba(0,100,169,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, 1080, 1350);

  // top/bottom stripes
  ctx.fillStyle = '#0064a9'; ctx.fillRect(0, 0, 360, 10);
  ctx.fillStyle = '#4fa121'; ctx.fillRect(360, 0, 360, 10);
  ctx.fillStyle = '#ef2559'; ctx.fillRect(720, 0, 360, 10);
  ctx.fillStyle = '#0064a9'; ctx.fillRect(0, 1340, 360, 10);
  ctx.fillStyle = '#4fa121'; ctx.fillRect(360, 1340, 360, 10);
  ctx.fillStyle = '#ef2559'; ctx.fillRect(720, 1340, 360, 10);

  // border
  strokeRoundRect(ctx, 1.5, 1.5, 1077, 1347, 34, 'rgba(255,255,255,0.12)', 3);

  // header block
  ctx.drawImage(logoMain, 42, 58, 200, 200);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(270, 82); ctx.lineTo(270, 240); ctx.stroke();
  drawText(ctx, 'MI AVANCE EN', 295, 120, { size: 24, weight: 500, color: 'rgba(255,255,255,0.75)' });
  const challenge = p.titulo_reto || p.nombre_reto || 'Reto de kilómetros';
  const challengeSize = fitText(ctx, challenge, 720, 74, 900);
  drawText(ctx, challenge, 295, 214, { size: challengeSize, weight: 900, color: '#fff' });

  // athlete row
  const nameSize = fitText(ctx, p.nombre_completo, 620, 78, 900);
  drawText(ctx, p.nombre_completo, 48, 362, { size: nameSize, weight: 900, color: '#fff' });
  fillRoundRect(ctx, 48, 380, 100, 66, 28, '#ef2559');
  drawText(ctx, `#${p.numero_competidor}`, 98, 425, { size: 28, weight: 900, color: '#fff', align: 'center' });
  fillRoundRect(ctx, 196, 384, 176, 58, 28, 'rgba(79,161,33,0.20)');
  strokeRoundRect(ctx, 196, 384, 176, 58, 28, 'rgba(79,161,33,0.55)', 2);
  drawText(ctx, p.modalidad_label, 284, 423, { size: 28, weight: 800, color: '#d7f8bf', align: 'center' });
  fillRoundRect(ctx, 784, 326, 248, 78, 36, 'rgba(255,255,255,0.08)');
  strokeRoundRect(ctx, 784, 326, 248, 78, 36, 'rgba(255,255,255,0.16)', 2);
  drawText(ctx, 'MI AVANCE', 908, 377, { size: 28, weight: 900, color: '#fff', align: 'center' });

  // totals
  drawText(ctx, 'TOTAL ACUMULADO', 48, 492, { size: 24, weight: 800, color: 'rgba(255,255,255,0.75)', letterSpacing: 2 });
  drawText(ctx, fmt(s.total), 48, 612, { size: 92, weight: 900, color: '#95ff3f' });
  drawText(ctx, 'km', 192, 612, { size: 44, weight: 800, color: '#fff', baseline: 'alphabetic' });
  drawText(ctx, `de ${fmt(p.meta_km)} km`, 48, 650, { size: 28, weight: 500, color: 'rgba(255,255,255,0.88)' });

  drawText(ctx, `${fmt(s.pct)}%`, 1020, 608, { size: 96, weight: 900, color: '#fff', align: 'right' });
  drawText(ctx, 'completado', 1020, 650, { size: 28, weight: 500, color: 'rgba(255,255,255,0.88)', align: 'right' });

  // progress bar
  fillRoundRect(ctx, 48, 694, 984, 34, 17, 'rgba(255,255,255,0.10)');
  strokeRoundRect(ctx, 48, 694, 984, 34, 17, 'rgba(255,255,255,0.12)', 2);
  const progW = Math.max(0, Math.min(984, 984 * (s.pct / 100)));
  if (progW > 0) {
    const grad = ctx.createLinearGradient(48, 0, 48 + progW, 0);
    grad.addColorStop(0, '#0064a9');
    grad.addColorStop(0.5, '#4fa121');
    grad.addColorStop(1, '#ef2559');
    fillRoundRect(ctx, 48, 694, progW, 34, 17, grad);
  }

  drawText(ctx, 'Cada kilómetro me acerca a mi meta', 48, 782, { size: 28, weight: 700, fontStyle: 'italic', color: '#fff' });

  // discipline cards
  const cardY = 810;
  const cardW = 312;
  const cardH = 204;
  const gap = 22;
  const order = ['natacion', 'ciclismo', 'carrera'];
  const colors = { natacion: '#0064a9', ciclismo: '#4fa121', carrera: '#ef2559' };
  const borderColors = { natacion: '#0064a9', ciclismo: '#4fa121', carrera: '#ef2559' };

  for (let i = 0; i < order.length; i++) {
    const key = order[i];
    const x = 48 + i * (cardW + gap);
    const d = s.disciplines[key];
    fillRoundRect(ctx, x, cardY, cardW, cardH, 34, colors[key]);
    strokeRoundRect(ctx, x, cardY, cardW, cardH, 34, 'rgba(255,255,255,0.16)', 2);
    const icon = icons[key];
    ctx.drawImage(icon, x + 18, cardY + 18, 60, 60);
    drawText(ctx, disciplineMeta[key].label.toUpperCase(), x + 18, cardY + 130, { size: 24, weight: 800, color: 'rgba(255,255,255,0.80)', letterSpacing: 2 });
    drawText(ctx, `${fmt(d.realizado)} / ${fmt(d.objetivo)} km`, x + 18, cardY + 180, { size: 28, weight: 800, color: '#fff' });
  }

  // footer row
  ctx.drawImage(logoRayo, 52, 1040, 118, 50);
  drawText(ctx, 'TRIATLÓN IZCALLI 2026', 1020, 1068, { size: 28, weight: 800, color: 'rgba(255,255,255,0.85)', align: 'right', letterSpacing: 1 });
  drawText(ctx, 'FECHA LÍMITE · 20 DIC 2026', 1020, 1102, { size: 18, weight: 700, color: 'rgba(255,255,255,0.62)', align: 'right', letterSpacing: 1 });

  // sponsors
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 1130); ctx.lineTo(1032, 1130); ctx.stroke();
  drawText(ctx, 'CON EL APOYO DE', 540, 1190, { size: 22, weight: 800, color: 'rgba(255,255,255,0.74)', align: 'center', letterSpacing: 2 });
  // fit sponsors image in area
  const sponsorMaxW = 920;
  const sponsorMaxH = 120;
  const ratio = Math.min(sponsorMaxW / sponsors.width, sponsorMaxH / sponsors.height);
  const sw = sponsors.width * ratio;
  const sh = sponsors.height * ratio;
  const sx = (1080 - sw) / 2;
  const sy = 1215;
  ctx.drawImage(sponsors, sx, sy, sw, sh);

  ctx.restore();
  return canvas;
}

async function generateShareBlob() {
  const canvas = await renderShareCanvas();
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png", 1));
}

async function generateFinisherBlob() {
  const canvas = await renderFinisherCanvas();
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png", 1));
}

async function downloadShareImage() {
  const blob = await generateShareBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const p = state.participant;
  link.href = url;
  link.download = `avance-${p.numero_competidor}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}


async function downloadFinisherImage() {
  const blob = await generateFinisherBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const p = state.participant;
  link.href = url;
  link.download = `finisher-${p.numero_competidor}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function nativeShareFinisherImage() {
  const blob = await generateFinisherBlob();
  const p = state.participant;
  const file = new File([blob], `finisher-${p.numero_competidor}.png`, { type: "image/png" });
  const text = `¡${p.nombre_completo} completó ${challengeTitle(p)} con ${fmt(state.summary.total)} km acumulados!`;

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({
      title: "Soy finisher",
      text,
      files: [file],
    });
    return;
  }

  if (navigator.share) {
    await navigator.share({ title: "Soy finisher", text });
    showToast("Tu dispositivo no permite compartir la imagen. La descargamos mejor.");
    await downloadFinisherImage();
    return;
  }

  await downloadFinisherImage();
}

async function nativeShareImage() {
  const blob = await generateShareBlob();
  const p = state.participant;
  const file = new File([blob], `avance-${p.numero_competidor}.png`, { type: "image/png" });
  const text = `${p.nombre_completo} lleva ${fmt(state.summary.total)} km de ${fmt(p.meta_km)} km en ${challengeTitle(p)}.`;

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({
      title: "Mi avance en el reto",
      text,
      files: [file],
    });
    return;
  }

  if (navigator.share) {
    await navigator.share({ title: "Mi avance en el reto", text });
    showToast("Tu dispositivo no permite compartir la imagen. La descargamos mejor.");
    await downloadShareImage();
    return;
  }

  await downloadShareImage();
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  $("login-error").textContent = "";
  const btn = loginForm.querySelector("button[type=submit]");
  btn.disabled = true;
  btn.textContent = "Validando…";
  try {
    await login($("email").value, $("numero").value);
  } catch (err) {
    $("login-error").textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "Entrar a mi reto";
  }
});

activityForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  $("activity-error").textContent = "";
  const fd = new FormData(activityForm);
  const btn = activityForm.querySelector("button[type=submit]");
  const disciplina = String(fd.get("disciplina") || "");
  const km = Number($("activity-km").value);
  let confirmSwimmingKm = false;

  if (disciplina === "natacion" && km >= 100) {
    confirmSwimmingKm = window.confirm(
      "Los datos de entrada son en km, ¿estás seguro de enviar los datos correctos?\n\n" +
      `Estás registrando ${fmt(km)} km de natación.`
    );
    if (!confirmSwimmingKm) return;
  }

  btn.disabled = true;
  btn.textContent = "Guardando…";

  try {
    const data = await api("/api/activity", {
      method: "POST",
      body: JSON.stringify({
        disciplina,
        km,
        fecha: $("activity-date").value,
        confirmSwimmingKm,
      }),
    });
    state = {
      ...state,
      participant: data.participant || state.participant,
      summary: data.summary,
      activities: data.activities || [data.activity, ...(state.activities || [])],
    };
    render();
    dialog.close();
    showToast(`¡Listo! Sumaste ${fmt(data.activity.km)} km.`);
  } catch (err) {
    $("activity-error").textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "Guardar actividad";
  }
});

$("open-activity").addEventListener("click", openDialog);
document.addEventListener("click", (e) => {
  if (e.target.classList.contains("open-activity-alt")) openDialog();
  const edit = e.target.closest?.(".activity-self-edit");
  if (edit) openSelfActivityEdit(edit.dataset.activityId);
});
$("close-dialog").addEventListener("click", () => dialog.close());
$("logout").addEventListener("click", () => logout());
$("open-share").addEventListener("click", showShareView);
$("back-dashboard").addEventListener("click", showDashboard);
$("download-share").addEventListener("click", async () => {
  try {
    await downloadShareImage();
  } catch (e) {
    console.error(e);
    showToast("No se pudo generar la imagen.");
  }
});
window.addEventListener("resize", updateSharePreviewScale);

$("native-share").addEventListener("click", async () => {
  try {
    await nativeShareImage();
  } catch (e) {
    console.error(e);
    showToast("No se pudo compartir en este dispositivo.");
  }
});

$("download-finisher")?.addEventListener("click", async () => {
  try {
    await downloadFinisherImage();
  } catch (e) {
    console.error(e);
    showToast("No se pudo generar la imagen finisher.");
  }
});

$("native-share-finisher")?.addEventListener("click", async () => {
  try {
    await nativeShareFinisherImage();
  } catch (e) {
    console.error(e);
    showToast("No se pudo compartir la imagen finisher.");
  }
});

(async function init() {
  $("activity-date").max = maxActivityDate();
  updateSharePreviewScale();
  if (!localStorage.getItem(tokenKey)) return;
  try {
    await loadDashboard();
  } catch {
    logout(false);
  }
})();


const publicProfileButton = $("open-public-profile");
if (publicProfileButton) publicProfileButton.addEventListener("click", () => {
  const id = state?.participant?.public_id;
  if (!id) return showToast("Tu perfil público aún no está disponible.");
  window.open(`/atleta/${encodeURIComponent(id)}`, "_blank", "noopener");
});

const supportShareButton = $("share-support-profile");
if (supportShareButton) supportShareButton.addEventListener("click", async () => {
  const id = state?.participant?.public_id;
  if (!id) return showToast("Tu perfil público aún no está disponible.");

  const url = `${window.location.origin}/atleta/${encodeURIComponent(id)}`;
  const title = `Apoya a ${state.participant.nombre_completo}`;
  const text = `¡Acompáñame en mi reto! Puedes ver mi avance y dejarme un mensaje de apoyo.`;

  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
  }

  try {
    await navigator.clipboard.writeText(url);
    showToast("Enlace de tu perfil copiado.");
  } catch {
    window.prompt("Copia el enlace de tu perfil:", url);
  }
});



$("self-edit-form")?.addEventListener("submit", saveSelfActivityEdit);
$("close-self-edit")?.addEventListener("click", () => $("self-edit-dialog").close());
$("cancel-self-edit")?.addEventListener("click", () => $("self-edit-dialog").close());

$("invite-friend")?.addEventListener("click", async () => {
  const formUrl = "https://docs.google.com/forms/d/e/1FAIpQLScC5-1vIzTTbIpQpDxm15WQLvemFGRnd5XKk5gRPADtGm9Tqg/viewform";
  const text = "Únete al Reto Virtual de Triatlón Izcalli. Usa el código RayoBikeVirtual en tu formulario de inscripción.";
  try {
    if (navigator.share) await navigator.share({ title:"Reto Virtual Izcalli", text, url:formUrl });
    else { await navigator.clipboard.writeText(`${text} ${formUrl}`); showToast("Invitación copiada."); }
  } catch (e) { if (e?.name !== "AbortError") window.prompt("Copia esta invitación:", `${text} ${formUrl}`); }
});
