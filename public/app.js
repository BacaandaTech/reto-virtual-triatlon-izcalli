const $ = (id) => document.getElementById(id);
const loginView = $("login-view");
const appView = $("app-view");
const dashboardView = $("dashboard-view");
const shareView = $("share-view");
const loginForm = $("login-form");
const dialog = $("activity-dialog");
const activityForm = $("activity-form");
const tokenKey = "retoVirtualToken";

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

function firstName(full) {
  return String(full || "").trim().split(/\s+/)[0] || "Atleta";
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
  if (challenge) challenge.textContent = p.nombre_reto || "Reto de kilómetros";

  $("total-km").textContent = fmt(s.total);
  $("goal-km").textContent = `${fmt(p.meta_km)} km`;
  $("remaining-km").textContent = fmt(s.remaining);
  $("percent").textContent = `${fmt(s.pct)}% completado`;
  $("total-progress").style.width = `${s.pct}%`;

  const goalDone = s.remaining <= 0;
  $("goal-message").textContent = goalDone ? "¡Meta completada!" : "Sigue sumando";
  $("motivation").textContent =
    goalDone ? "¡Lo lograste! Tu constancia te llevó hasta la meta." :
    s.pct >= 75 ? "Ya estás muy cerca. Sigue empujando." :
    s.pct >= 40 ? "Buen ritmo. Cada sesión cuenta." :
    "Cada kilómetro te acerca a la meta.";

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

  $("share-challenge-name").textContent = p.nombre_reto || "Reto de kilómetros";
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
  $("activity-error").textContent = "";
  $("activity-km").value = "";
  $("activity-date").value = today();
  $("activity-date").max = today();
  dialog.showModal();
}

async function generateShareBlob() {
  renderShareCard();
  await document.fonts?.ready;

  const original = $("share-card");
  const clone = original.cloneNode(true);
  clone.id = "share-card-export";
  clone.style.position = "fixed";
  clone.style.left = "-20000px";
  clone.style.top = "0";
  clone.style.width = "1080px";
  clone.style.height = "1350px";
  clone.style.transform = "none";
  clone.style.maxWidth = "none";
  clone.style.zIndex = "-1";
  document.body.appendChild(clone);

  await waitForImages(clone);

  const canvas = await window.html2canvas(clone, {
    backgroundColor: null,
    width: 1080,
    height: 1350,
    scale: 1,
    useCORS: true,
    logging: false,
    windowWidth: 1080,
    windowHeight: 1350,
  });

  clone.remove();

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

async function nativeShareImage() {
  const blob = await generateShareBlob();
  const p = state.participant;
  const file = new File([blob], `avance-${p.numero_competidor}.png`, { type: "image/png" });
  const text = `${p.nombre_completo} lleva ${fmt(state.summary.total)} km de ${fmt(p.meta_km)} km en ${p.nombre_reto || 'su reto'}.`;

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
  btn.disabled = true;
  btn.textContent = "Guardando…";

  try {
    const data = await api("/api/activity", {
      method: "POST",
      body: JSON.stringify({
        disciplina: fd.get("disciplina"),
        km: Number($("activity-km").value),
        fecha: $("activity-date").value,
      }),
    });
    state = {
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

(async function init() {
  $("activity-date").max = today();
  updateSharePreviewScale();
  if (!localStorage.getItem(tokenKey)) return;
  try {
    await loadDashboard();
  } catch {
    logout(false);
  }
})();
