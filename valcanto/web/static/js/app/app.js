// VALCANTO app shell: sign-in, navigation, notifications, quick actions and routing.
import { api, whenSignedOut } from "./api.js";
import { $, $$, html, mount, icon, raw, animate, enter, toast, avatar, ago, reduced } from "./ui.js";
import { renderAuth } from "./auth.js";

const VIEWS = {
  dashboard: { title: "Today", icon: "home", load: () => import("./dashboard.js") },
  inbox: { title: "Inbox", icon: "inbox", load: () => import("./inbox.js") },
  calendar: { title: "Calendar", icon: "calendar", load: () => import("./calendar.js") },
  clients: { title: "Clients", icon: "clients", load: () => import("./clients.js") },
  campaigns: { title: "Campaigns", icon: "megaphone", load: () => import("./campaigns.js") },
  automations: { title: "Automations", icon: "bolt", load: () => import("./automations.js") },
  studio: { title: "Content Studio", icon: "sparkle", load: () => import("./studio.js") },
  profile: { title: "Business profile", icon: "store", load: () => import("./profile.js") },
  plans: { title: "Plan & billing", icon: "card", load: () => import("./plans.js") },
  export: { title: "Export", icon: "download", load: () => import("./export.js") },
};
const NAV = [
  ["Run the shop", ["dashboard", "inbox", "calendar", "clients"]],
  ["Grow", ["campaigns", "automations", "studio"]],
  ["Settings", ["profile", "plans", "export"]],
];
const TABS = ["dashboard", "inbox", "calendar", "clients"];

const state = { me: null, unread: 0, notices: [] };
const root = $("#root");

export const go = (path) => { if (location.hash !== "#" + path) location.hash = path; else route(); };

function wordmark() {
  return raw(`<a class="wordmark" href="#dashboard" aria-label="VALCANTO home"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 17 14 33 31 6" fill="none" stroke="currentColor" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M35.5-3c.6 3.6 1.7 4.7 5.3 5.3-3.6.6-4.7 1.7-5.3 5.3-.6-3.6-1.7-4.7-5.3-5.3 3.6-.6 4.7-1.7 5.3-5.3Z" fill="var(--pole-red)"/></svg>ALCANTO</a>`);
}

function navItem(id) {
  const v = VIEWS[id];
  return html`<a class="nav-item" href="#${id}" data-nav="${id}">${icon(v.icon)}<span>${v.title}</span>${id === "inbox" ? html`<b class="badge" data-unread hidden></b>` : ""}</a>`;
}

function renderShell() {
  const { user, business } = state.me;
  mount(root, html`
    <div class="shell">
      <aside class="sidebar glass" aria-label="Main navigation">
        <div class="side-top">${wordmark()}</div>
        <button class="shop-switch" type="button" data-go="profile">
          <span class="shop-icon">${business.name.slice(0, 1)}</span>
          <span><strong data-biz-name>${business.name}</strong><small>Edit business profile</small></span>
        </button>
        <nav class="side-nav">
          ${NAV.map(([label, ids]) => html`<p class="nav-label">${label}</p>${ids.map(navItem)}`)}
        </nav>
        <div class="side-plan" data-plan-meter></div>
        <div class="side-user">
          ${avatar(user.name)}
          <span><strong>${user.name}</strong><small>${user.email}</small></span>
          <button class="icon-btn" type="button" data-signout aria-label="Sign out" title="Sign out">${icon("logout")}</button>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <button class="icon-btn mobile-only" type="button" data-more aria-label="Open menu">${icon("menu")}</button>
          <h1 class="page-title" data-title>Today</h1>
          <button class="search-btn" type="button" data-palette>${icon("search")}<span>Search or jump to</span><kbd>⌘K</kbd></button>
          <button class="icon-btn" type="button" data-theme aria-label="Switch light or dark theme">${icon(document.documentElement.dataset.theme === "light" ? "moon" : "sun")}</button>
          <div class="bell-wrap">
            <button class="icon-btn" type="button" data-bell aria-label="Notifications" aria-expanded="false">${icon("bell")}<b class="dot" data-bell-dot hidden></b></button>
          </div>
          <button class="btn btn-primary btn-small desktop-only" type="button" data-new-booking>${icon("plus")}New booking</button>
        </header>
        <main id="view" class="view" tabindex="-1"></main>
      </div>

      <nav class="tabbar glass" aria-label="Quick navigation">
        ${TABS.map((id) => html`<a href="#${id}" data-nav="${id}">${icon(VIEWS[id].icon)}<span>${id === "dashboard" ? "Today" : VIEWS[id].title}</span>${id === "inbox" ? html`<b class="badge" data-unread hidden></b>` : ""}</a>`)}
        <button type="button" data-more>${icon("more")}<span>More</span></button>
      </nav>
    </div>`);

  root.addEventListener("click", onShellClick);
  refreshChrome();
}

async function onShellClick(e) {
  const t = e.target.closest("button, a");
  if (!t) return;
  if (t.matches("[data-go]")) go(t.dataset.go);
  if (t.matches("[data-signout]")) { await api.post("/api/auth/signout"); location.href = "/"; }
  if (t.matches("[data-theme]")) {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("valcanto-theme", next);
    mount(t, icon(next === "light" ? "moon" : "sun"));
  }
  if (t.matches("[data-palette]")) openPalette();
  if (t.matches("[data-bell]")) toggleNotices(t);
  if (t.matches("[data-more]")) openMoreSheet();
  if (t.matches("[data-new-booking]")) (await import("./calendar.js")).newBooking({ onDone: () => route() });
}

// Badges, plan meter and notifications come from the API.
export async function refreshChrome() {
  try {
    const [convos, plan, dash] = await Promise.all([api.get("/api/conversations"), api.get("/api/plan"), api.get("/api/dashboard")]);
    state.unread = convos.filter((c) => c.unread).length;
    $$("[data-unread]").forEach((b) => { b.hidden = !state.unread; b.textContent = state.unread; });
    state.notices = dash.suggestions;
    state.activity = dash.activity;
    $("[data-bell-dot]").hidden = !state.notices.length;
    const p = plan.plans.find((x) => x.id === plan.plan);
    const aiPct = plan.limits.ai ? Math.min(100, Math.round((plan.usage.ai / plan.limits.ai) * 100)) : 0;
    mount($("[data-plan-meter]"), html`
      <a href="#plans" class="plan-card">
        <span class="plan-row"><strong>${p.name} plan</strong>${plan.plan !== "business" ? html`<em>Upgrade</em>` : ""}</span>
        <span class="meter" role="img" aria-label="${plan.usage.ai} of ${plan.limits.ai ?? "unlimited"} AI drafts used"><i style="width:${plan.limits.ai ? aiPct : 4}%"></i></span>
        <small>${plan.usage.ai} of ${plan.limits.ai ?? "unlimited"} AI drafts this month</small>
      </a>`);
  } catch { /* the view shows its own error */ }
}

function toggleNotices(btn) {
  const existing = $(".notices");
  if (existing) { existing.remove(); btn.setAttribute("aria-expanded", "false"); return; }
  btn.setAttribute("aria-expanded", "true");
  const panel = document.createElement("div");
  panel.className = "notices glass";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Notifications");
  mount(panel, html`
    <h2>For you</h2>
    ${state.notices.length ? state.notices.map((n) => html`<button class="notice" type="button" data-action="${n.action}">${icon(n.id === "inbox" ? "inbox" : n.id === "birthdays" ? "sparkle" : n.id === "quiet" ? "calendar" : "megaphone")}<span><strong>${n.title}</strong><small>${n.body}</small></span></button>`) : html`<p class="muted">You're all caught up.</p>`}
    <h2>Recent activity</h2>
    <ul class="activity">${(state.activity || []).slice(0, 5).map((a) => html`<li><span>${a.text}</span><time>${ago(a.at)}</time></li>`)}</ul>`);
  btn.parentElement.append(panel);
  animate(panel, { opacity: [0, 1], y: [-8, 0], scale: [0.98, 1] }, { type: "spring", stiffness: 400, damping: 30 });
  panel.addEventListener("click", (e) => {
    const n = e.target.closest("[data-action]");
    if (n) { runAction(n.dataset.action); panel.remove(); }
  });
  setTimeout(() => document.addEventListener("click", function off(e) {
    if (!panel.contains(e.target) && !btn.contains(e.target)) { panel.remove(); btn.setAttribute("aria-expanded", "false"); document.removeEventListener("click", off); }
  }), 0);
}

export function runAction(action) {
  if (action.startsWith("campaign:")) go(`campaigns/new/${action.split(":")[1]}`);
  else go(action);
}

// Quick actions (⌘K) --------------------------------------------------------------------
async function openPalette() {
  if ($(".palette")) return;
  const back = document.createElement("div");
  back.className = "modal-back palette-back";
  const box = document.createElement("div");
  box.className = "palette glass";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Search or jump to");
  mount(box, html`<label class="palette-input">${icon("search")}<input type="search" placeholder="Search clients, or type an action" aria-label="Search" autocomplete="off"></label><ul class="palette-list" role="listbox"></ul>`);
  back.append(box);
  document.body.append(back);
  animate(box, { opacity: [0, 1], scale: [0.97, 1], y: [-10, 0] }, { type: "spring", stiffness: 380, damping: 30 });
  const input = $("input", box);
  const list = $(".palette-list", box);
  const actions = [
    ["New booking", "calendar", async () => (await import("./calendar.js")).newBooking({ onDone: () => route() })],
    ["Add a client", "clients", async () => (await import("./clients.js")).addClient()],
    ["Write a campaign", "megaphone", () => go("campaigns/new/winback")],
    ["Create a social post", "sparkle", () => go("studio")],
    ...Object.entries(VIEWS).map(([id, v]) => [`Go to ${v.title}`, v.icon, () => go(id)]),
  ];
  let items = [];
  let active = 0;
  const close = () => { back.remove(); document.removeEventListener("keydown", onKey); };
  const draw = async () => {
    const q = input.value.trim().toLowerCase();
    items = actions.filter(([label]) => label.toLowerCase().includes(q)).map(([label, ic, run]) => ({ label, ic, run }));
    if (q.length > 1) {
      const clients = await api.get(`/api/clients?q=${encodeURIComponent(q)}`).catch(() => []);
      items = [...clients.slice(0, 5).map((c) => ({ label: c.name, sub: c.phone, client: c, run: () => go(`clients/${c.id}`) })), ...items];
    }
    active = Math.min(active, Math.max(items.length - 1, 0));
    mount(list, items.length ? items.map((it, i) => html`<li role="option" aria-selected="${i === active}" data-i="${i}" class="${i === active ? "on" : ""}">${it.client ? avatar(it.label, "sm") : icon(it.ic)}<span>${it.label}</span>${it.sub ? html`<small>${it.sub}</small>` : ""}</li>`) : html`<li class="empty">Nothing matches "${input.value}". Try a client's name.</li>`);
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
    if (e.key === "ArrowDown") { active = Math.min(active + 1, items.length - 1); draw(); e.preventDefault(); }
    if (e.key === "ArrowUp") { active = Math.max(active - 1, 0); draw(); e.preventDefault(); }
    if (e.key === "Enter" && items[active]) { close(); items[active].run(); }
  };
  document.addEventListener("keydown", onKey);
  input.addEventListener("input", () => { active = 0; draw(); });
  list.addEventListener("click", (e) => { const li = e.target.closest("[data-i]"); if (li) { close(); items[+li.dataset.i].run(); } });
  back.addEventListener("mousedown", (e) => { if (e.target === back) close(); });
  draw();
  input.focus();
}

function openMoreSheet() {
  const back = document.createElement("div");
  back.className = "modal-back sheet-back";
  const sheet = document.createElement("div");
  sheet.className = "sheet glass";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-label", "Menu");
  mount(sheet, html`<span class="grabber"></span>${NAV.map(([label, ids]) => html`<p class="nav-label">${label}</p><div class="sheet-grid">${ids.map((id) => html`<a href="#${id}">${icon(VIEWS[id].icon)}<span>${VIEWS[id].title}</span></a>`)}</div>`)}
    <button class="btn" type="button" data-signout>${icon("logout")}Sign out</button>`);
  back.append(sheet);
  document.body.append(back);
  animate(sheet, { y: ["100%", "0%"] }, { type: "spring", stiffness: 300, damping: 32 });
  const close = () => {
    if (reduced() || !window.Motion) return back.remove();
    animate(sheet, { y: "100%" }, { duration: 0.25 }).then(() => back.remove());
  };
  back.addEventListener("click", async (e) => {
    if (e.target === back || e.target.closest("a")) close();
    if (e.target.closest("[data-signout]")) { await api.post("/api/auth/signout"); location.href = "/"; }
  });
}

// routing --------------------------------------------------------------------------------
let routeToken = 0;
async function route() {
  const hash = location.hash.slice(1) || "dashboard";
  if (hash === "signin" || hash === "signup") {
    if (state.me) return go("dashboard");
    return renderAuth(root, hash, boot);
  }
  if (!state.me) return;
  const [id, ...params] = hash.split("/");
  const view = VIEWS[id] ? id : "dashboard";
  const token = ++routeToken;
  $$("[data-nav]").forEach((a) => (a.dataset.nav === view ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  $("[data-title]").textContent = VIEWS[view].title;
  document.body.dataset.view = view;
  document.title = `${VIEWS[view].title} | VALCANTO`;
  $(".notices")?.remove();

  const el = $("#view");
  mount(el, html`<div class="skeleton-page"><i></i><i></i><i></i><i></i></div>`);
  try {
    const mod = await VIEWS[view].load();
    if (token !== routeToken) return;
    const page = document.createElement("div");
    page.className = "page";
    await mod.render(page, { params, go, me: state.me, refresh: refreshChrome, runAction });
    if (token !== routeToken) return;
    el.replaceChildren(page);
    enter($$(".enter", page));
    animate(page, { opacity: [0, 1], y: [6, 0] }, { duration: 0.3 });
  } catch (err) {
    if (err.status === 401) return;
    mount(el, html`<div class="empty-state glass"><h2>This page didn't load</h2><p>${err.message}</p><button class="btn btn-primary" type="button" onclick="location.reload()">Reload</button></div>`);
  }
}

async function boot() {
  try {
    state.me = await api.get("/api/me");
  } catch {
    state.me = null;
    const want = location.hash.slice(1);
    return renderAuth(root, want === "signup" ? "signup" : "signin", boot);
  }
  if (["signin", "signup", ""].includes(location.hash.slice(1))) history.replaceState(null, "", "#dashboard");
  renderShell();
  applyStaffColours();
  route();
}

export async function applyStaffColours(profile) {
  const p = profile || (await api.get("/api/profile").catch(() => null));
  p?.staff.forEach((s) => document.documentElement.style.setProperty(`--staff-${s.id}`, s.color));
}

whenSignedOut(() => {
  if (!state.me) return;
  state.me = null; toast("Your session ended. Sign in again to carry on.", "error"); renderAuth(root, "signin", boot); });
addEventListener("hashchange", route);
addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && state.me) { e.preventDefault(); openPalette(); }
});
export const setBusinessName = (name) => { state.me.business.name = name; $$("[data-biz-name]").forEach((x) => (x.textContent = name)); };
boot();
