// Small UI toolkit: safe HTML, formatting, toasts, modals, motion helpers.

// Escapes every interpolated value unless it was made with raw() or is a nested html``.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Safe(String(s));
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const part = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(part).join("") : esc(v));
export const html = (strings, ...values) => new Safe(strings.reduce((out, s, i) => out + s + (i < values.length ? part(values[i]) : ""), ""));

export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
export function mount(el, content) { el.innerHTML = part(content); return el; }

// formatting --------------------------------------------------------------------
export const money = (n) => "£" + Number(n || 0).toLocaleString("en-GB");
export const pad = (n) => String(n).padStart(2, "0");
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (s) => { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
export const parseDT = (s) => { const d = parseDate(s); const [h, mi] = s.slice(11, 16).split(":").map(Number); d.setHours(h || 0, mi || 0); return d; };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const dayName = (d, style = "long") => d.toLocaleDateString("en-GB", { weekday: style });
export const niceDate = (s) => parseDate(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const longDate = (d) => d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
export const time = (s) => s.slice(11, 16);
export const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
export const hue = (name) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
export const avatar = (name, size = "") => html`<span class="avatar ${size}" style="--hue:${hue(name)}" aria-hidden="true">${initials(name)}</span>`;
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function ago(at) {
  const mins = Math.round((Date.now() - parseDT(at)) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h`;
  const days = Math.round(mins / 1440);
  return days < 7 ? `${days}d` : niceDate(at);
}

export function relativeDay(s) {
  const today = parseDate(isoDate(new Date()));
  const diff = Math.round((parseDate(s) - today) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1 && diff < 7) return dayName(parseDate(s));
  return niceDate(s);
}

// motion --------------------------------------------------------------------------
export const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export function animate(el, keyframes, options = {}) {
  if (!el || reduced() || !window.Motion) return Promise.resolve();
  return window.Motion.animate(el, keyframes, { duration: 0.35, ease: [0.22, 1, 0.36, 1], ...options });
}
export function enter(els, delay = 0.04) {
  const list = Array.isArray(els) ? els : [...els];
  if (!list.length || reduced() || !window.Motion) return;
  window.Motion.animate(list, { opacity: [0, 1], y: [8, 0] }, { duration: 0.4, delay: window.Motion.stagger(delay), ease: [0.22, 1, 0.36, 1] });
}
export function countUp(el, to, format = (n) => n) {
  if (reduced() || !window.Motion) { el.textContent = format(to); return; }
  window.Motion.animate(0, to, { duration: 0.9, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => (el.textContent = format(Math.round(v))) });
}

// toasts --------------------------------------------------------------------------
export function toast(message, kind = "ok") {
  let host = $("#toasts");
  const el = document.createElement("div");
  el.className = `toast glass toast-${kind}`;
  el.setAttribute("role", kind === "error" ? "alert" : "status");
  mount(el, html`<span class="toast-dot"></span><span>${message}</span>`);
  host.append(el);
  animate(el, { opacity: [0, 1], y: [16, 0], scale: [0.96, 1] }, { type: "spring", stiffness: 380, damping: 28 });
  setTimeout(() => animate(el, { opacity: 0, y: 8 }, { duration: 0.25 }).then(() => el.remove()), kind === "error" ? 5200 : 3200);
}

// modal ---------------------------------------------------------------------------
// Opens a dialog. `build(body, close)` fills it; resolves with what close() gets.
export function modal(title, build, { wide = false } = {}) {
  return new Promise((resolve) => {
    const back = document.createElement("div");
    back.className = "modal-back";
    const box = document.createElement("div");
    box.className = `modal glass${wide ? " modal-wide" : ""}`;
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "modal-title");
    mount(box, html`<header class="modal-head"><h2 id="modal-title">${title}</h2>
      <button class="icon-btn" type="button" data-close aria-label="Close">${icon("x")}</button></header><div class="modal-body"></div>`);
    back.append(box);
    document.body.append(back);
    const opener = document.activeElement;
    const close = (value) => {
      document.removeEventListener("keydown", onKey);
      animate(box, { opacity: 0, scale: 0.97 }, { duration: 0.18 });
      animate(back, { opacity: 0 }, { duration: 0.2 }).then(() => { back.remove(); opener?.focus?.(); });
      if (reduced() || !window.Motion) { back.remove(); opener?.focus?.(); }
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === "Escape") close(null);
      if (e.key === "Tab") {
        const f = $$("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])", box).filter((x) => !x.disabled);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
        else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    back.addEventListener("mousedown", (e) => { if (e.target === back) close(null); });
    $("[data-close]", box).addEventListener("click", () => close(null));
    build($(".modal-body", box), close);
    animate(back, { opacity: [0, 1] }, { duration: 0.2 });
    animate(box, { opacity: [0, 1], scale: [0.96, 1], y: [12, 0] }, { type: "spring", stiffness: 340, damping: 28 });
    setTimeout(() => ($("[autofocus]", box) || $("input, textarea, select, button:not([data-close])", box))?.focus(), 30);
  });
}

export function confirmBox(title, text, action = "Confirm", danger = false) {
  return modal(title, (body, close) => {
    mount(body, html`<p class="muted">${text}</p><div class="form-actions">
      <button class="btn" type="button" data-no>Cancel</button>
      <button class="btn ${danger ? "btn-danger" : "btn-primary"}" type="button" data-yes autofocus>${action}</button></div>`);
    $("[data-no]", body).onclick = () => close(false);
    $("[data-yes]", body).onclick = () => close(true);
  });
}

// Disables a button while an async action runs and shows a label.
export async function busy(btn, label, fn) {
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner" aria-hidden="true"></span>${esc(label)}`;
  try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = old; }
}

export async function copy(text, what = "Copied") {
  try { await navigator.clipboard.writeText(text); toast(what); }
  catch { toast("Your browser blocked copying. Select the text and copy it instead.", "error"); }
}

// icons (1.6px strokes, 24 grid) ------------------------------------------------------
const PATHS = {
  home: "M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z",
  inbox: "M4 13.5 6.3 5.6A2 2 0 0 1 8.2 4h7.6a2 2 0 0 1 1.9 1.6L20 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 13.5h4.5l1 2.5h5l1-2.5H20",
  calendar: "M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10h16M8 3.5V7M16 3.5V7",
  clients: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18.5 14.5a6.5 6.5 0 0 1 3 5.5",
  bolt: "M13 3 5 13.5h6L10 21l8-10.5h-6z",
  megaphone: "M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12",
  sparkle: "M12 3c.8 4.6 2.4 6.2 7 7-4.6.8-6.2 2.4-7 7-.8-4.6-2.4-6.2-7-7 4.6-.8 6.2-2.4 7-7zM19 16c.3 1.8 1 2.5 2.8 2.8-1.8.3-2.5 1-2.8 2.8-.3-1.8-1-2.5-2.8-2.8 1.8-.3 2.5-1 2.8-2.8z",
  store: "M4 9.5 5.5 4h13L20 9.5M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5 12v8h14v-8M10 20v-5h4v5",
  card: "M3.5 6.5h17a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM2.5 10.5h19M6 14.5h4",
  download: "M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  plus: "M12 5v14M5 12h14",
  x: "M6 6l12 12M18 6 6 18",
  moon: "M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4",
  chevronLeft: "M14.5 6 8.5 12l6 6",
  chevronRight: "M9.5 6l6 6-6 6",
  send: "M4 12 20 4l-4 16-4-7zM12 13l8-9",
  copy: "M9 9h10v10H9zM5 15V5h10",
  check: "M5 12.5 9.5 17 19 7",
  logout: "M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h9",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  phone: "M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z",
  trash: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13",
  arrowUp: "M12 19V5M6 11l6-6 6 6",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2",
  menu: "M4 7h16M4 12h16M4 17h16",
  refresh: "M19.5 9A8 8 0 0 0 5 7.5M4.5 15A8 8 0 0 0 19 16.5M19.5 4v5h-5M4.5 20v-5h5",
};
export const icon = (name, cls = "") => raw(`<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name] || ""}"/></svg>`);

export const channelLabel = { sms: "Text", whatsapp: "WhatsApp", instagram: "Instagram" };
export const statusLabel = { booked: "Booked", done: "Done", no_show: "No-show", cancelled: "Cancelled" };
