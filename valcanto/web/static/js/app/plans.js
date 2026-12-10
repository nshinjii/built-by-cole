// Plan & billing: usage against limits and switching plans.
import { api } from "./api.js";
import { $$, html, mount, toast, confirmBox, animate } from "./ui.js";

const FEATURES = {
  free: ["Inbox, calendar and client records", "AI replies in your shop's voice", "Export any time"],
  starter: ["Everything in Free", "Reminders and rebooking nudges", "Review requests"],
  pro: ["Everything in Starter", "Campaigns to fill quiet days", "Content Studio for social posts"],
  business: ["Everything in Pro", "Several locations", "Onboarding call with our team"],
};

function meter(label, used, limit) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 6;
  return html`<div class="usage"><p><strong>${label}</strong><span>${used.toLocaleString("en-GB")} of ${limit ? limit.toLocaleString("en-GB") : "unlimited"}</span></p>
    <span class="meter big ${pct >= 90 ? "warn" : ""}" role="progressbar" aria-label="${label}" aria-valuenow="${used}" aria-valuemin="0" aria-valuemax="${limit ?? used}"><i style="width:${pct}%"></i></span></div>`;
}

export async function render(page, { go, refresh }) {
  const p = await api.get("/api/plan");
  const current = p.plans.find((x) => x.id === p.plan);
  mount(page, html`
    <section class="panel glass enter usage-panel">
      <header class="panel-head"><h3>You're on ${current.name}</h3><span class="muted">${current.price ? `£${current.price} a month` : "Free"}</span></header>
      ${meter("Clients", p.usage.clients, p.limits.clients)}
      ${meter("AI drafts this month", p.usage.ai, p.limits.ai)}
    </section>
    <div class="plans-grid">
      ${p.plans.map((x) => html`<article class="plan-card-lg glass enter ${x.id === p.plan ? "current" : ""} ${x.id === "pro" ? "best" : ""}">
        <h3>${x.name}${x.id === "pro" ? html` <span class="chip">Most shops pick this</span>` : ""}</h3>
        <p class="price"><span>£${x.price}</span>${x.price ? "/month" : ""}</p>
        <ul>
          <li>${x.clients ? `Up to ${x.clients.toLocaleString("en-GB")} clients` : "Unlimited clients"}</li>
          <li>${x.ai ? `${x.ai.toLocaleString("en-GB")} AI drafts a month` : "Unlimited AI drafts"}</li>
          ${FEATURES[x.id].map((f) => html`<li>${f}</li>`)}
        </ul>
        ${x.id === p.plan ? html`<span class="btn btn-block current-label" aria-current="true">Your plan</span>`
          : html`<button class="btn btn-block ${x.id === "pro" ? "btn-primary" : ""}" type="button" data-plan="${x.id}">${x.price > current.price ? `Upgrade to ${x.name}` : `Switch to ${x.name}`}</button>`}
      </article>`)}
    </div>
    <p class="muted small enter">This is a demo, so no card is charged when you switch.</p>`);

  page.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-plan]");
    if (!b) return;
    const target = p.plans.find((x) => x.id === b.dataset.plan);
    const ok = await confirmBox(`Switch to ${target.name}?`, target.price ? `£${target.price} a month from today. You can change again whenever you like.` : "Your data stays. Limits apply from now.", `Switch to ${target.name}`);
    if (!ok) return;
    await api.put("/api/plan", { plan: target.id });
    toast(`You're on ${target.name} now`);
    refresh();
    go("plans");
  });
}
