// Clients: searchable list, full client record, add and edit.
import { api } from "./api.js";
import { $, $$, html, mount, icon, money, avatar, niceDate, relativeDay, time, toast, modal, confirmBox, busy, statusLabel, animate, plural } from "./ui.js";

let staffCache = null;
const staff = async () => (staffCache ||= (await api.get("/api/profile")).staff);

function clientForm(body, close, client = {}, team = []) {
  mount(body, html`
    <form class="form" novalidate>
      <label class="field"><span>Name</span><input name="name" value="${client.name || ""}" required autocomplete="off"></label>
      <div class="form-row">
        <label class="field"><span>Mobile</span><input name="phone" type="tel" value="${client.phone || ""}" autocomplete="off"></label>
        <label class="field"><span>Email</span><input name="email" type="email" value="${client.email || ""}" autocomplete="off"></label>
      </div>
      <div class="form-row">
        <label class="field"><span>Usually sees</span><select name="preferred_staff">${team.map((s) => html`<option value="${s.id}" ${s.id === client.preferred_staff ? "selected" : ""}>${s.name}</option>`)}</select></label>
        <label class="field"><span>Birthday</span><input name="birthday" placeholder="MM-DD" pattern="\\d{2}-\\d{2}" value="${client.birthday || ""}"></label>
      </div>
      <label class="field"><span>Tags</span><input name="tags" value="${(client.tags || []).join(", ")}" placeholder="VIP, Regular, Beard club"><small>Separate tags with commas.</small></label>
      <label class="field"><span>Notes</span><textarea name="notes" rows="3" placeholder="How they like their cut, anything to remember">${client.notes || ""}</textarea></label>
      <p class="form-error" role="alert" hidden></p>
      <div class="form-actions"><button class="btn" type="button" data-cancel>Cancel</button><button class="btn btn-primary" type="submit">${client.id ? "Save changes" : "Add client"}</button></div>
    </form>`);
  const form = $("form", body);
  $("[data-cancel]", body).onclick = () => close(null);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const payload = { ...f, preferred_staff: +f.preferred_staff, tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean) };
    try {
      const saved = await busy($("[type=submit]", form), "Saving", () => client.id ? api.put(`/api/clients/${client.id}`, payload) : api.post("/api/clients", payload));
      close(saved);
    } catch (err) {
      const box = $(".form-error", form);
      box.hidden = false;
      mount(box, err.status === 403 ? html`${err.message} <a href="#plans">See plans</a>` : err.message);
    }
  });
}

export async function addClient() {
  const team = await staff();
  const saved = await modal("Add a client", (body, close) => clientForm(body, close, {}, team));
  if (saved) { toast(`${saved.name} added`); location.hash = `clients/${saved.id}`; }
}

function listView(page, clients) {
  const tags = [...new Set(clients.flatMap((c) => c.tags))].sort();
  mount(page, html`
    <section class="toolbar enter">
      <label class="search-field">${icon("search")}<input type="search" placeholder="Search by name, phone or tag" aria-label="Search clients" data-search></label>
      <div class="chips" role="group" aria-label="Filter by tag"><button type="button" class="chip-btn on" data-tag="">Everyone</button>${tags.map((t) => html`<button type="button" class="chip-btn" data-tag="${t}">${t}</button>`)}</div>
      <button class="btn btn-primary" type="button" data-add>${icon("plus")}Add client</button>
    </section>
    <section class="panel glass enter">
      <table class="table clients-table">
        <thead><tr><th>Client</th><th>Usually sees</th><th>Last visit</th><th>Next booking</th><th class="num">Visits</th><th class="num">Spent</th></tr></thead>
        <tbody data-rows></tbody>
      </table>
      <p class="empty" data-none hidden></p>
    </section>`);

  const team = staffCache || [];
  let tag = "";
  const draw = () => {
    const q = $("[data-search]", page).value.trim().toLowerCase();
    const rows = clients.filter((c) => (!tag || c.tags.includes(tag)) && (!q || [c.name, c.phone, c.email, ...c.tags].join(" ").toLowerCase().includes(q)));
    mount($("[data-rows]", page), rows.map((c) => html`
      <tr data-id="${c.id}" tabindex="0">
        <td><span class="who">${avatar(c.name, "sm")}<span><strong>${c.name}</strong><small>${c.phone || c.email || "No contact details"}</small></span>${c.tags.map((t) => html`<b class="tag">${t}</b>`)}</span></td>
        <td>${team.find((s) => s.id === c.preferred_staff)?.name.split(" ")[0] || ""}</td>
        <td>${c.last_visit ? niceDate(c.last_visit) : html`<span class="muted">Not yet</span>`}</td>
        <td>${c.next_booking ? html`<span class="pill">${relativeDay(c.next_booking)} ${time(c.next_booking)}</span>` : html`<span class="muted">None</span>`}</td>
        <td class="num">${c.visits}</td><td class="num">${money(c.total_spend)}</td>
      </tr>`));
    const none = $("[data-none]", page);
    none.hidden = rows.length > 0;
    none.textContent = q ? `No clients match "${q}". Check the spelling, or add them as a new client.` : "No clients with that tag yet.";
  };
  draw();
  $("[data-search]", page).addEventListener("input", draw);
  page.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-tag]");
    if (chip) { tag = chip.dataset.tag; $$("[data-tag]", page).forEach((c) => c.classList.toggle("on", c === chip)); draw(); }
    if (e.target.closest("[data-add]")) addClient();
    const row = e.target.closest("tr[data-id]");
    if (row) location.hash = `clients/${row.dataset.id}`;
  });
  page.addEventListener("keydown", (e) => { const row = e.target.closest("tr[data-id]"); if (row && e.key === "Enter") location.hash = `clients/${row.dataset.id}`; });
}

async function detailView(page, id, go) {
  const [c, team] = await Promise.all([api.get(`/api/clients/${id}`), staff()]);
  const usual = team.find((s) => s.id === c.preferred_staff);
  const gaps = c.bookings.filter((b) => b.status === "done").map((b) => b.start).sort();
  let cadence = null;
  if (gaps.length > 1) cadence = Math.round((new Date(gaps.at(-1)) - new Date(gaps[0])) / 86400000 / (gaps.length - 1));

  mount(page, html`
    <a class="back-link" href="#clients">${icon("chevronLeft")}All clients</a>
    <section class="client-head glass enter">
      ${avatar(c.name, "xl")}
      <div class="client-id">
        <h2 class="display">${c.name}</h2>
        <p class="muted">${[c.phone, c.email].filter(Boolean).join("  |  ") || "No contact details yet"}</p>
        <p>${c.tags.map((t) => html`<b class="tag">${t}</b>`)}</p>
      </div>
      <div class="client-actions">
        <button class="btn btn-primary" type="button" data-book>${icon("calendar")}Book in</button>
        ${c.conversation_id ? html`<a class="btn" href="#inbox/${c.conversation_id}">${icon("inbox")}Messages</a>` : ""}
        <button class="btn" type="button" data-edit>Edit</button>
      </div>
    </section>

    <section class="stats stats-4">
      <article class="stat glass enter"><h3>Visits</h3><p class="stat-num">${c.visits}</p></article>
      <article class="stat glass enter"><h3>Spent</h3><p class="stat-num">${money(c.total_spend)}</p></article>
      <article class="stat glass enter"><h3>Comes in every</h3><p class="stat-num">${cadence ? plural(Math.round(cadence / 7) || 1, "week") : "New"}</p></article>
      <article class="stat glass enter"><h3>Next booking</h3><p class="stat-num small">${c.next_booking ? `${relativeDay(c.next_booking)}, ${time(c.next_booking)}` : "None yet"}</p></article>
    </section>

    <div class="client-grid">
      <section class="panel glass enter">
        <header class="panel-head"><h3>Notes</h3><span class="muted" data-saved></span></header>
        <textarea class="notes" data-notes rows="5" aria-label="Notes about ${c.name}" placeholder="How they like their cut, allergies, anything worth remembering">${c.notes}</textarea>
        <p class="muted small">Usually sees ${usual ? usual.name : "anyone"}.${c.birthday ? ` Birthday ${c.birthday.split("-").reverse().join("/")}.` : ""} Saved automatically.</p>
      </section>
      <section class="panel glass enter">
        <header class="panel-head"><h3>History</h3><span class="muted">${plural(c.bookings.length, "booking")}</span></header>
        ${c.bookings.length ? html`<ul class="history">${c.bookings.map((b) => html`<li><span class="h-date">${relativeDay(b.start)}<small>${time(b.start)}</small></span><span>${b.service_name}<small>with ${b.staff_name.split(" ")[0]}</small></span><span class="status s-${b.status}">${statusLabel[b.status]}</span><span class="num">${money(b.price)}</span></li>`)}</ul>`
          : html`<p class="empty">No visits yet. Book their first appointment.</p>`}
      </section>
    </div>
    <button class="btn btn-ghost-danger" type="button" data-delete>${icon("trash")}Delete client</button>`);

  const notes = $("[data-notes]", page);
  let timer;
  notes.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      await api.put(`/api/clients/${id}`, { notes: notes.value });
      const s = $("[data-saved]", page);
      s.textContent = "Saved";
      animate(s, { opacity: [0, 1] });
    }, 600);
  });
  page.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.matches("[data-edit]")) {
      const saved = await modal(`Edit ${c.name}`, (body, close) => clientForm(body, close, c, team));
      if (saved) { toast("Changes saved"); go(`clients/${id}`); }
    }
    if (b.matches("[data-book]")) (await import("./calendar.js")).newBooking({ clientId: c.id, staffId: c.preferred_staff, onDone: () => go(`clients/${id}`) });
    if (b.matches("[data-delete]")) {
      const ok = await confirmBox(`Delete ${c.name}?`, "Their bookings and messages are deleted too. You can't undo this.", "Delete client", true);
      if (ok) { await api.del(`/api/clients/${id}`); toast(`${c.name} deleted`); go("clients"); }
    }
  });
}

export async function render(page, { params, go }) {
  await staff();
  if (params[0]) return detailView(page, params[0], go);
  listView(page, await api.get("/api/clients"));
}
