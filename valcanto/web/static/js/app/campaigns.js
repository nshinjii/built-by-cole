// Campaigns: VALCANTO writes an offer for a group of clients; you check it and send it.
import { api } from "./api.js";
import { $, $$, html, mount, icon, raw, niceDate, toast, busy, confirmBox, animate, plural } from "./ui.js";

const GOALS = [
  { id: "winback", title: "Win back regulars", body: "For clients past their usual visit." },
  { id: "quiet_day", title: "Fill a quiet day", body: "Finds your emptiest day this week." },
  { id: "new_service", title: "Launch something new", body: "Tell everyone about a new service." },
  { id: "holiday", title: "Holiday rush", body: "Get people booked before slots go." },
];
const AUDIENCES = [["all", "Everyone"], ["overdue", "Due a visit"], ["vip", "VIPs"], ["new", "New clients"]];
const audienceName = Object.fromEntries(AUDIENCES);
const DEFAULT_AUDIENCE = { winback: "overdue", quiet_day: "all", new_service: "all", holiday: "all" };

// Shows {first_name} as a highlighted merge field.
const withMerge = (text) => raw(String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])).replaceAll("{first_name}", '<mark class="merge">first name</mark>'));

export async function render(page, { params, go, refresh }) {
  const campaigns = await api.get("/api/campaigns");
  let goal = params[0] === "new" && GOALS.some((g) => g.id === params[1]) ? params[1] : "winback";
  let audience = DEFAULT_AUDIENCE[goal];
  let variant = 0;

  mount(page, html`
    <div class="campaign-layout">
      <section class="panel glass enter composer-panel" aria-labelledby="new-camp">
        <header class="panel-head"><h3 id="new-camp">New campaign</h3></header>
        <fieldset class="goal-grid"><legend>What's it for?</legend>
          ${GOALS.map((g) => html`<label class="goal ${g.id === goal ? "on" : ""}"><input type="radio" name="goal" value="${g.id}" ${g.id === goal ? "checked" : ""}><strong>${g.title}</strong><span>${g.body}</span></label>`)}
        </fieldset>
        <fieldset><legend>Who gets it?</legend>
          <div class="segmented" data-aud>${AUDIENCES.map(([id, label]) => html`<button type="button" aria-pressed="${id === audience}" data-a="${id}">${label}</button>`)}</div>
        </fieldset>
        <button class="btn btn-ai btn-block" type="button" data-generate>${icon("sparkle")}Write it with VALCANTO</button>
        <div class="draft" data-draft hidden>
          <label class="field"><span>Campaign name</span><input data-name></label>
          <label class="field"><span>Message</span><textarea rows="4" data-message></textarea><small>Use {first_name} and VALCANTO fills in each client's name.</small></label>
          <div class="draft-actions">
            <button class="link" type="button" data-again>${icon("refresh")}Try another version</button>
            <span class="spacer"></span>
            <button class="btn" type="button" data-save>Save draft</button>
            <button class="btn btn-primary" type="button" data-send>${icon("send")}Send now</button>
          </div>
        </div>
        <p class="form-error" role="alert" hidden></p>
      </section>

      <section class="phone-preview enter" aria-label="Preview on a phone">
        <div class="phone glass">
          <span class="phone-notch"></span>
          <p class="phone-from">Text message</p>
          <div class="msg in" data-preview><p class="muted">Pick a goal and VALCANTO writes the message here.</p></div>
          <p class="phone-reach" data-reach></p>
        </div>
      </section>
    </div>

    <section class="panel glass enter">
      <header class="panel-head"><h3>Your campaigns</h3><span class="muted">${plural(campaigns.length, "campaign")}</span></header>
      ${campaigns.length ? html`<table class="table">
        <thead><tr><th>Campaign</th><th>Audience</th><th>Status</th><th class="num">Sent to</th><th class="num">Bookings</th><th></th></tr></thead>
        <tbody>${campaigns.map((c) => html`<tr>
          <td><strong>${c.name}</strong><small class="clamp">${withMerge(c.message)}</small></td>
          <td>${audienceName[c.audience] || c.audience}</td>
          <td>${c.status === "sent" ? html`<span class="status s-done">Sent ${niceDate(c.sent_at)}</span>` : html`<span class="status s-booked">Draft</span>`}</td>
          <td class="num">${c.status === "sent" ? c.sent_count : ""}</td>
          <td class="num">${c.status === "sent" ? c.bookings : ""}</td>
          <td class="num">${c.status === "draft" ? html`<button class="btn btn-small" type="button" data-send-id="${c.id}" data-aud="${c.audience}">Send</button>` : ""}</td>
        </tr>`)}</tbody></table>` : html`<p class="empty">No campaigns yet. Write your first one above.</p>`}
    </section>`);

  const err = $(".form-error", page);
  const name = $("[data-name]", page), message = $("[data-message]", page), preview = $("[data-preview]", page);
  let count = 0;
  const drawPreview = () => {
    mount(preview, html`<p>${withMerge(message.value || "")}</p>`);
    $("[data-reach]", page).textContent = `Goes to ${plural(count, "client")}`;
  };
  message.addEventListener("input", drawPreview);

  const generate = async (btn) => {
    err.hidden = true;
    try {
      const d = await busy(btn, "Writing", () => api.post("/api/ai/campaign", { goal, audience, variant }));
      name.value = d.name;
      message.value = d.message;
      count = d.audience_count;
      $("[data-draft]", page).hidden = false;
      drawPreview();
      animate(preview, { opacity: [0, 1], y: [12, 0], scale: [0.97, 1] }, { type: "spring", stiffness: 300, damping: 24 });
      refresh();
    } catch (ex) { err.hidden = false; mount(err, ex.status === 403 ? html`${ex.message} <a href="#plans">See plans</a>` : ex.message); }
  };

  const save = async () => api.post("/api/campaigns", { name: name.value, audience, message: message.value });
  const sendFlow = async (id, aud, n) => {
    const who = n == null ? `everyone in "${audienceName[aud]}"` : `${plural(n, "client")} in "${audienceName[aud]}"`;
    const ok = await confirmBox("Send this campaign?", `It goes to ${who} straight away.`, "Send it");
    if (!ok) return;
    const res = await api.post(`/api/campaigns/${id}/send`);
    toast(`Sent to ${plural(res.sent_count, "client")}`);
    refresh();
    go("campaigns");
  };

  page.addEventListener("change", (e) => {
    if (e.target.name === "goal") {
      goal = e.target.value;
      audience = DEFAULT_AUDIENCE[goal];
      variant = 0;
      $$(".goal", page).forEach((g) => g.classList.toggle("on", g.contains(e.target)));
      $$("[data-a]", page).forEach((b) => b.setAttribute("aria-pressed", b.dataset.a === audience));
      if (!$("[data-draft]", page).hidden) generate($("[data-generate]", page));
    }
  });
  page.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    try {
      if (b.dataset.a) {
        audience = b.dataset.a;
        $$("[data-a]", page).forEach((x) => x.setAttribute("aria-pressed", x === b));
        if (!$("[data-draft]", page).hidden) generate($("[data-generate]", page));
      }
      if (b.matches("[data-generate]")) generate(b);
      if (b.matches("[data-again]")) { variant += 1; generate($("[data-generate]", page)); }
      if (b.matches("[data-save]")) { await busy(b, "Saving", save); toast("Draft saved"); go("campaigns"); }
      if (b.matches("[data-send]")) { const c = await save(); await sendFlow(c.id, audience, count); }
      if (b.dataset.sendId) await sendFlow(+b.dataset.sendId, b.dataset.aud, null);
    } catch (ex) { toast(ex.message, "error"); }
  });

  if (params[0] === "new") generate($("[data-generate]", page));
}
