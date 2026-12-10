// Calendar: day (a column per chair), week and month views, with drag to reschedule.
import { api } from "./api.js";
import { $, $$, html, mount, icon, money, isoDate, parseDate, parseDT, addDays, dayName, pad, time, toast, modal, busy, animate, statusLabel, relativeDay } from "./ui.js";

const START = 8 * 60, END = 20 * 60, SLOT = 15, PX = 12; // 15 minutes = 12px
const y = (mins) => ((mins - START) / SLOT) * PX;
const minsOf = (start) => +start.slice(11, 13) * 60 + +start.slice(14, 16);
const hhmm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const mondayOf = (d) => addDays(d, -((d.getDay() + 6) % 7));

let profile = null;
const getProfile = async () => (profile ||= await api.get("/api/profile"));
export const forgetProfile = () => (profile = null);

// New booking --------------------------------------------------------------------------
export async function newBooking({ clientId, staffId, date, start, onDone } = {}) {
  const [p, clients] = await Promise.all([getProfile(), api.get("/api/clients")]);
  const day = date || isoDate(new Date());
  let startMin = start ?? Math.min(Math.max(Math.ceil((new Date().getHours() * 60 + new Date().getMinutes()) / 15) * 15, 9 * 60), 19 * 60);
  const times = [];
  for (let m = START; m < END; m += SLOT) times.push(hhmm(m));
  const saved = await modal("New booking", (body, close) => {
    mount(body, html`
      <form class="form" novalidate>
        <label class="field"><span>Client</span><select name="client_id" required>
          <option value="">Choose a client</option>
          ${clients.map((c) => html`<option value="${c.id}" ${c.id === clientId ? "selected" : ""}>${c.name}</option>`)}</select></label>
        <label class="field"><span>Service</span><select name="service_id">${p.services.map((s) => html`<option value="${s.id}">${s.name} (${s.duration} min, ${money(s.price)})</option>`)}</select></label>
        <label class="field"><span>With</span><select name="staff_id">${p.staff.map((s) => html`<option value="${s.id}" ${s.id === staffId ? "selected" : ""}>${s.name}</option>`)}</select></label>
        <div class="form-row">
          <label class="field"><span>Day</span><input type="date" name="date" value="${day}" required></label>
          <label class="field"><span>Time</span><select name="time">${times.map((t) => html`<option ${t === hhmm(startMin) ? "selected" : ""}>${t}</option>`)}</select></label>
        </div>
        <p class="form-error" role="alert" hidden></p>
        <div class="form-actions"><button class="btn" type="button" data-cancel>Cancel</button><button class="btn btn-primary" type="submit">Book it</button></div>
      </form>`);
    const form = $("form", body);
    $("[data-cancel]", body).onclick = () => close(null);
    form.addEventListener("change", (e) => {
      if (e.target.name === "client_id") {
        const c = clients.find((x) => x.id === +e.target.value);
        if (c) form.staff_id.value = c.preferred_staff;
      }
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form));
      const err = $(".form-error", form);
      if (!f.client_id) { err.hidden = false; err.textContent = "Choose who the booking is for."; return; }
      try {
        const b = await busy($("[type=submit]", form), "Booking", () => api.post("/api/bookings", { client_id: +f.client_id, staff_id: +f.staff_id, service_id: +f.service_id, start: `${f.date}T${f.time}` }));
        close(b);
      } catch (ex) { err.hidden = false; err.textContent = ex.message; animate(err, { x: [0, -6, 6, 0] }, { duration: 0.3 }); }
    });
  });
  if (saved) { toast(`Booked: ${saved.client_name}, ${relativeDay(saved.start).toLowerCase()} at ${time(saved.start)}`); onDone?.(saved); }
}

async function bookingDetails(b, onChange) {
  await modal(b.client_name, (body, close) => {
    mount(body, html`
      <dl class="facts facts-wide">
        <div><dt>When</dt><dd>${relativeDay(b.start)}, ${time(b.start)}</dd></div>
        <div><dt>Service</dt><dd>${b.service_name}</dd></div>
        <div><dt>With</dt><dd>${b.staff_name}</dd></div>
        <div><dt>Price</dt><dd>${money(b.price)}</dd></div>
      </dl>
      <p>Status: <span class="status s-${b.status}">${statusLabel[b.status]}</span></p>
      <div class="form-actions spread">
        <a class="btn" href="#clients/${b.client_id}">Open client</a>
        <span>
          ${b.status === "booked" ? html`<button class="btn" type="button" data-s="no_show">No-show</button><button class="btn btn-ghost-danger" type="button" data-s="cancelled">Cancel booking</button><button class="btn btn-primary" type="button" data-s="done">Mark done</button>` : html`<button class="btn" type="button" data-s="booked">Set back to booked</button>`}
        </span>
      </div>`);
    $("a", body).onclick = () => close(null);
    body.addEventListener("click", async (e) => {
      const s = e.target.closest("[data-s]");
      if (!s) return;
      try {
        const res = await api.put(`/api/bookings/${b.id}`, { status: s.dataset.s });
        toast(`${res.client_name}: ${statusLabel[res.status].toLowerCase()}`);
        close(res);
        onChange();
      } catch (ex) { toast(ex.message, "error"); }
    });
  });
}

// Lay overlapping bookings side by side. Only bookings that overlap share the width.
function lanes(events) {
  const sorted = [...events].sort((a, b) => a.start.localeCompare(b.start));
  let cluster = [], ends = [], clusterEnd = -1;
  const close = () => { cluster.forEach((e) => (e._lanes = ends.length)); cluster = []; ends = []; };
  for (const e of sorted) {
    const s = minsOf(e.start);
    if (s >= clusterEnd) close();
    let lane = ends.findIndex((end) => end <= s);
    if (lane === -1) lane = ends.length;
    ends[lane] = s + e.duration;
    e._lane = lane;
    cluster.push(e);
    clusterEnd = Math.max(clusterEnd, s + e.duration);
  }
  close();
  return sorted;
}

function eventBlock(b, colour) {
  const s = minsOf(b.start);
  const top = y(Math.max(s, START));
  const height = Math.max((b.duration / SLOT) * PX - 2, 20);
  const w = 100 / (b._lanes || 1);
  return html`<button type="button" class="event s-${b.status}" data-id="${b.id}" style="top:${top}px;height:${height}px;left:calc(${(b._lane || 0) * w}% + 2px);width:calc(${w}% - 4px);--c:${colour}"
    aria-label="${b.client_name}, ${b.service_name}, ${time(b.start)}, ${b.staff_name}. Drag to move.">
    <strong>${b.client_name}</strong><span>${time(b.start)} ${b.service_name}</span></button>`;
}

function gridTimes() {
  const rows = [];
  for (let m = START; m < END; m += 60) rows.push(html`<span style="top:${y(m)}px">${hhmm(m)}</span>`);
  return rows;
}

export async function render(page, { params, go, refresh }) {
  const p = await getProfile();
  const view = ["day", "week", "month"].includes(params[0]) ? params[0] : "day";
  const date = params[1] ? parseDate(params[1]) : parseDate(isoDate(new Date()));
  const todayIso = isoDate(new Date());
  const reload = () => go(location.hash.slice(1) || "calendar");
  const colourOf = (staffId) => p.staff.find((s) => s.id === staffId)?.color || "var(--accent)";

  let from, to, label;
  if (view === "day") { from = to = isoDate(date); label = `${relativeDay(from) === "Today" ? "Today, " : ""}${date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}`; }
  if (view === "week") { const m = mondayOf(date); from = isoDate(m); to = isoDate(addDays(m, 6)); label = `${m.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} to ${addDays(m, 6).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`; }
  if (view === "month") { const f = new Date(date.getFullYear(), date.getMonth(), 1); from = isoDate(mondayOf(f)); to = isoDate(addDays(mondayOf(f), 41)); label = date.toLocaleDateString("en-GB", { month: "long", year: "numeric" }); }
  const bookings = (await api.get(`/api/bookings?from=${from}&to=${to}`)).filter((b) => b.status !== "cancelled");

  const step = (dir) => {
    const d = view === "day" ? addDays(date, dir) : view === "week" ? addDays(date, 7 * dir) : new Date(date.getFullYear(), date.getMonth() + dir, 1);
    go(`calendar/${view}/${isoDate(d)}`);
  };

  mount(page, html`
    <section class="toolbar cal-toolbar enter">
      <div class="cal-nav">
        <button class="icon-btn" type="button" data-step="-1" aria-label="Previous">${icon("chevronLeft")}</button>
        <button class="btn btn-small" type="button" data-today>Today</button>
        <button class="icon-btn" type="button" data-step="1" aria-label="Next">${icon("chevronRight")}</button>
        <h2 class="cal-label">${label}</h2>
      </div>
      <div class="segmented" role="tablist" aria-label="Calendar view">
        ${["day", "week", "month"].map((v) => html`<button type="button" role="tab" aria-selected="${v === view}" data-view="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`)}
      </div>
      <button class="btn btn-primary" type="button" data-new>${icon("plus")}New booking</button>
    </section>
    <section class="panel glass enter cal-panel" data-cal></section>
    <p class="muted small cal-hint">${view === "month" ? "Pick a day to see it in detail." : "Drag a booking to move it. Click an empty slot to book someone in."}</p>`);

  const cal = $("[data-cal]", page);
  let columns = [];

  if (view === "month") {
    const first = parseDate(from);
    const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i));
    mount(cal, html`<div class="month">
      ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => html`<span class="month-dow">${d}</span>`)}
      ${cells.map((d) => {
        const iso = isoDate(d);
        const list = bookings.filter((b) => b.start.startsWith(iso));
        return html`<a class="month-cell ${d.getMonth() !== date.getMonth() ? "other" : ""} ${iso === todayIso ? "today" : ""}" href="#calendar/day/${iso}">
          <span class="month-num">${d.getDate()}</span>
          ${list.slice(0, 3).map((b) => html`<span class="month-ev" style="--c:${colourOf(b.staff_id)}">${time(b.start)} ${b.client_name.split(" ")[0]}</span>`)}
          ${list.length > 3 ? html`<span class="month-more">${list.length - 3} more</span>` : ""}
          ${list.length ? html`<span class="visually-hidden">${list.length} bookings</span>` : ""}
        </a>`;
      })}</div>`);
  } else {
    columns = view === "day"
      ? p.staff.map((s) => ({ key: s.id, title: s.name.split(" ")[0], sub: s.role, colour: s.color, date: from, staffId: s.id, events: bookings.filter((b) => b.staff_id === s.id) }))
      : Array.from({ length: 7 }, (_, i) => { const d = addDays(parseDate(from), i); const iso = isoDate(d); return { key: iso, title: dayName(d, "short"), sub: d.getDate(), date: iso, today: iso === todayIso, events: bookings.filter((b) => b.start.startsWith(iso)) }; });
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    mount(cal, html`
      <div class="grid-head" style="--cols:${columns.length}"><span></span>${columns.map((c) => html`<div class="col-head ${c.today ? "today" : ""}">${c.colour ? html`<i style="background:${c.colour}"></i>` : ""}<strong>${c.title}</strong><small>${c.sub}</small></div>`)}</div>
      <div class="grid-scroll" style="--cols:${columns.length}">
        <div class="grid" style="--cols:${columns.length}; height:${y(END)}px">
          <div class="times">${gridTimes()}</div>
          ${columns.map((c, i) => html`<div class="col ${c.today || (view === "day" && from === todayIso) ? "is-today" : ""}" data-col="${i}">
            ${lanes(c.events).map((b) => eventBlock(b, view === "day" ? c.colour : colourOf(b.staff_id)))}
          </div>`)}
          ${(view === "day" ? from === todayIso : from <= todayIso && todayIso <= to) && nowMin > START && nowMin < END ? html`<div class="now-line" style="top:${y(nowMin)}px"><span>${hhmm(nowMin)}</span></div>` : ""}
        </div>
      </div>`);
    const scroller = $(".grid-scroll", cal);
    scroller.scrollTop = Math.max(y(Math.min(Math.max(nowMin, 9 * 60), 17 * 60)) - 120, 0);
    enableDrag();
  }

  function enableDrag() {
    const grid = $(".grid", cal);
    const cols = $$(".col", grid);
    let drag = null;

    grid.addEventListener("pointerdown", (e) => {
      const el = e.target.closest(".event");
      if (!el || e.button !== 0) return;
      const b = bookings.find((x) => x.id === +el.dataset.id);
      drag = { el, b, x: e.clientX, y: e.clientY, moved: false, col: +el.closest(".col").dataset.col, top: el.offsetTop };
      el.setPointerCapture(e.pointerId);
    });
    grid.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      if (!drag.moved) { drag.moved = true; drag.el.classList.add("dragging"); drag.label = document.createElement("span"); drag.label.className = "drag-time"; drag.el.append(drag.label); }
      const colIndex = cols.findIndex((c) => { const r = c.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right; });
      const target = colIndex === -1 ? drag.col : colIndex;
      const snapped = Math.round((drag.top + dy) / PX) * PX;
      const mins = Math.min(Math.max(START + (snapped / PX) * SLOT, START), END - drag.b.duration);
      const colRect = cols[target].getBoundingClientRect(), fromRect = cols[drag.col].getBoundingClientRect();
      drag.el.style.transform = `translate(${colRect.left - fromRect.left}px, ${y(mins) - drag.top}px)`;
      drag.target = { col: target, mins };
      drag.label.textContent = hhmm(mins) + (view === "day" ? ` with ${columns[target].title}` : ` ${columns[target].title}`);
    });
    const finish = async (e) => {
      if (!drag) return;
      const { el, b, moved, target } = drag;
      drag = null;
      if (!moved) return bookingDetails(b, () => reload());
      el.classList.remove("dragging");
      el.querySelector(".drag-time")?.remove();
      const col = columns[target.col];
      const newStart = `${col.date}T${hhmm(target.mins)}`;
      const body = { start: newStart };
      if (view === "day") body.staff_id = col.staffId;
      if (newStart === b.start && (view !== "day" || col.staffId === b.staff_id)) { el.style.transform = ""; return; }
      try {
        const res = await api.put(`/api/bookings/${b.id}`, body);
        toast(`Moved ${res.client_name} to ${relativeDay(res.start).toLowerCase()} at ${time(res.start)}${view === "day" ? ` with ${res.staff_name.split(" ")[0]}` : ""}`);
        reload();
      } catch (ex) {
        toast(ex.message, "error");
        animate(el, { transform: "translate(0px, 0px)" }, { type: "spring", stiffness: 300, damping: 22 }).then(() => (el.style.transform = ""));
        if (!window.Motion) el.style.transform = "";
      }
    };
    grid.addEventListener("pointerup", finish);
    grid.addEventListener("pointercancel", () => { if (drag) { drag.el.style.transform = ""; drag.el.classList.remove("dragging"); drag = null; } });
    grid.addEventListener("keydown", (e) => {
      const el = e.target.closest(".event");
      if (el && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); bookingDetails(bookings.find((x) => x.id === +el.dataset.id), () => reload()); }
    });
    // Click an empty slot to book.
    grid.addEventListener("click", (e) => {
      const col = e.target.closest(".col");
      if (!col || e.target.closest(".event")) return;
      const r = col.getBoundingClientRect();
      const mins = START + Math.floor((e.clientY - r.top) / PX) * SLOT;
      const c = columns[+col.dataset.col];
      newBooking({ staffId: c.staffId, date: c.date, start: Math.min(mins, END - 60), onDone: () => reload() });
    });
  }

  page.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.step) step(+b.dataset.step);
    if (b.matches("[data-today]")) go(`calendar/${view}/${todayIso}`);
    if (b.dataset.view) go(`calendar/${b.dataset.view}/${isoDate(date)}`);
    if (b.matches("[data-new]")) newBooking({ date: view === "day" ? from : undefined, onDone: () => reload() });
  });
}
