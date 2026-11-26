const $ = (id) => document.getElementById(id);
const loginView = $("login-view");
const appView = $("app-view");
const loginForm = $("login-form");
const dialog = $("activity-dialog");
const activityForm = $("activity-form");
const tokenKey = "retoVirtualToken";

const disciplineMeta = {
  natacion: { label: "Natación", icon: "🏊" },
  ciclismo: { label: "Ciclismo", icon: "🚴" },
  carrera: { label: "Carrera", icon: "🏃" },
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

function showToast(text) {
  const t = $("toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 3000);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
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
  render();
}

function render() {
  const p = state.participant;
  const s = state.summary;

  $("athlete-number").textContent = `#${p.numero_competidor}`;
  $("athlete-modality").textContent = p.modalidad_label;
  $("athlete-name").textContent = firstName(p.nombre_completo);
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
      <div class="discipline-icon">${meta.icon}</div>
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
    const meta = disciplineMeta[a.disciplina] || { icon:"•", label:a.disciplina_label || a.disciplina };
    const date = new Date(`${a.fecha}T12:00:00`);
    const dateText = date.toLocaleDateString("es-MX",{day:"numeric",month:"short",year:"numeric"});
    return `
      <article class="history-item">
        <div class="history-icon">${meta.icon}</div>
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
      <span><b>${meta.icon}</b>${meta.label}</span>`;
    wrap.appendChild(label);
  }
  const first = wrap.querySelector("input");
  if (first) first.checked = true;
}

function openDialog() {
  $("activity-error").textContent = "";
  $("activity-km").value = "";
  $("activity-date").value = today();
  $("activity-date").max = today();
  dialog.showModal();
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
    dialog.close();
    showToast(`¡Listo! Sumaste ${fmt(data.activity.km)} km.`);
    await loadDashboard();
  } catch (err) {
    $("activity-error").textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "Guardar actividad";
  }
});

$("open-activity").addEventListener("click", openDialog);
document.querySelectorAll(".open-activity-alt").forEach(b => b.addEventListener("click", openDialog));
$("close-dialog").addEventListener("click", () => dialog.close());
$("logout").addEventListener("click", () => logout());

(async function init() {
  $("activity-date").max = today();
  if (!localStorage.getItem(tokenKey)) return;
  try {
    await loadDashboard();
  } catch {
    logout(false);
  }
})();
