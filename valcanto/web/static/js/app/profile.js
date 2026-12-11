// Business profile: details, tone of voice, opening hours, team and services.
// VALCANTO uses all of this whenever it writes for the shop.
import { api } from "./api.js";
import { $, $$, html, mount, icon, toast, busy } from "./ui.js";
import { setBusinessName, applyStaffColours } from "./app.js";
import { forgetProfile } from "./calendar.js";

const TONES = [
  ["friendly", "Friendly", "Hi Aisha! Marcus has 17:15 free - want me to pop you in?"],
  ["professional", "Professional", "Hello Aisha, the next available appointment with Marcus is 17:15. Shall I reserve it?"],
  ["laid_back", "Laid-back", "Yes mate, Marcus has got 17:15. Want it?"],
];
const COLOURS = ["#E5484D", "#3E63DD", "#30A46C", "#F5A524", "#8E4EC6", "#12A594"];

export async function render(page) {
  const p = await api.get("/api/profile");
  const biz = p.business;
  const staffRow = (s) => html`<tr data-staff>
    <td><input aria-label="Name" data-k="name" value="${s.name}"></td><td><input aria-label="Role" data-k="role" value="${s.role}"></td>
    <td><input aria-label="Colour" type="color" data-k="color" value="${s.color}"></td>
    <td><button class="icon-btn" type="button" data-rm-row aria-label="Remove ${s.name}">${icon("trash")}</button><input type="hidden" data-k="id" value="${s.id}"></td></tr>`;
  const serviceRow = (s) => html`<tr data-service>
    <td><input aria-label="Service" data-k="name" value="${s.name}"></td>
    <td><input aria-label="Minutes" type="number" min="5" step="5" data-k="duration" value="${s.duration}"></td>
    <td><input aria-label="Price in pounds" type="number" min="0" data-k="price" value="${s.price}"></td>
    <td><button class="icon-btn" type="button" data-rm-row aria-label="Remove ${s.name}">${icon("trash")}</button><input type="hidden" data-k="id" value="${s.id}"></td></tr>`;

  mount(page, html`
    <form class="profile" data-form novalidate>
      <section class="panel glass enter">
        <header class="panel-head"><h3>Your business</h3></header>
        <div class="form-row">
          <label class="field"><span>Business name</span><input name="name" value="${biz.name}" required></label>
          <label class="field"><span>Type of business</span><input name="type" value="${biz.type}"></label>
        </div>
        <label class="field"><span>Tagline</span><input name="tagline" value="${biz.tagline}"></label>
        <div class="form-row">
          <label class="field"><span>Phone</span><input name="phone" value="${biz.phone}"></label>
          <label class="field"><span>Booking link</span><input name="booking_link" value="${biz.booking_link}"></label>
        </div>
        <label class="field"><span>Address</span><input name="address" value="${biz.address}"></label>
      </section>

      <section class="panel glass enter">
        <header class="panel-head"><h3>How VALCANTO sounds</h3></header>
        <div class="tone-grid">${TONES.map(([id, label, ex]) => html`<label class="tone ${biz.tone === id ? "on" : ""}"><input type="radio" name="tone" value="${id}" ${biz.tone === id ? "checked" : ""}><strong>${label}</strong><span class="msg out"><p>${ex}</p></span></label>`)}</div>
      </section>

      <section class="panel glass enter">
        <header class="panel-head"><h3>Opening hours</h3></header>
        <div class="hours">${biz.hours.map((h, i) => html`<div class="hours-row"><strong>${h.day}</strong>
          <label><span class="visually-hidden">${h.day} opens</span><input type="time" data-open="${i}" value="${h.open}"></label><span class="muted">to</span>
          <label><span class="visually-hidden">${h.day} closes</span><input type="time" data-close="${i}" value="${h.close}"></label></div>`)}</div>
      </section>

      <section class="panel glass enter">
        <header class="panel-head"><h3>Team</h3><button class="btn btn-small" type="button" data-add-staff>${icon("plus")}Add someone</button></header>
        <table class="table edit-table"><thead><tr><th>Name</th><th>Role</th><th>Colour</th><th></th></tr></thead><tbody data-staff-rows>${p.staff.map(staffRow)}</tbody></table>
      </section>

      <section class="panel glass enter">
        <header class="panel-head"><h3>Services and prices</h3><button class="btn btn-small" type="button" data-add-service>${icon("plus")}Add a service</button></header>
        <table class="table edit-table"><thead><tr><th>Service</th><th>Minutes</th><th>Price (£)</th><th></th></tr></thead><tbody data-service-rows>${p.services.map(serviceRow)}</tbody></table>
      </section>

      <div class="save-bar glass"><p class="form-error" role="alert" hidden></p><span class="muted small">VALCANTO uses this whenever it writes for you.</span><button class="btn btn-primary" type="submit">Save profile</button></div>
    </form>`);

  const form = $("[data-form]", page);
  const nextId = (rows) => Math.max(0, ...rows.map((r) => +$("[data-k=id]", r).value)) + 1;
  form.addEventListener("change", (e) => { if (e.target.name === "tone") $$(".tone", form).forEach((t) => t.classList.toggle("on", t.contains(e.target))); });
  form.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.matches("[data-rm-row]")) b.closest("tr").remove();
    if (b.matches("[data-add-staff]")) {
      const rows = $$("[data-staff]", form);
      $("[data-staff-rows]", form).insertAdjacentHTML("beforeend", staffRow({ id: nextId(rows), name: "", role: "Barber", color: COLOURS[rows.length % COLOURS.length] }).s);
      $("[data-staff]:last-child input", form).focus();
    }
    if (b.matches("[data-add-service]")) {
      const rows = $$("[data-service]", form);
      $("[data-service-rows]", form).insertAdjacentHTML("beforeend", serviceRow({ id: nextId(rows), name: "", duration: 30, price: 20 }).s);
      $("[data-service]:last-child input", form).focus();
    }
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $(".form-error", form);
    err.hidden = true;
    const f = new FormData(form);
    const read = (row) => Object.fromEntries($$("[data-k]", row).map((i) => [i.dataset.k, i.type === "number" || i.dataset.k === "id" ? +i.value : i.value.trim()]));
    const staff = $$("[data-staff]", form).map(read).filter((s) => s.name);
    const services = $$("[data-service]", form).map(read).filter((s) => s.name);
    const business = {
      ...biz, name: f.get("name").trim(), type: f.get("type"), tagline: f.get("tagline"), phone: f.get("phone"),
      booking_link: f.get("booking_link"), address: f.get("address"), tone: f.get("tone"),
      hours: biz.hours.map((h, i) => ({ day: h.day, open: $(`[data-open="${i}"]`, form).value, close: $(`[data-close="${i}"]`, form).value })),
    };
    try {
      const saved = await busy($("[type=submit]", form), "Saving", () => api.put("/api/profile", { business, staff, services }));
      setBusinessName(saved.business.name);
      applyStaffColours(saved);
      forgetProfile();
      toast("Profile saved");
    } catch (ex) { err.hidden = false; err.textContent = ex.message; }
  });
}
