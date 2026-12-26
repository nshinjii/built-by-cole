// Automations: messages VALCANTO sends on its own, each with an on/off switch.
import { api } from "./api.js";
import { html, mount, toast, animate } from "./ui.js";

const EXAMPLES = {
  1: "Hi Jordan, just a reminder you're in with Marcus tomorrow at 10:30. Need to move it? Tap here.",
  2: "Hi Sam, it's been about 5 weeks! Tom has Thursday at 17:15 free. Want it?",
  3: "Thanks for coming in today, Ellie! If you've got 20 seconds, a Google review really helps us.",
  4: "Happy birthday Kofi! Here's 20% off any cut this week. Book: valcanto.app/book/northside",
  5: "Hi Ryan, we missed you today. Want me to find you another slot this week?",
  6: "Thanks for your first visit, Lucy! Save this link to book next time: valcanto.app/book/northside",
};

export async function render(page, { refresh }) {
  const autos = await api.get("/api/automations");
  const on = autos.filter((a) => a.enabled).length;
  mount(page, html`
    <p class="lede-sm enter">${on} of ${autos.length} running. Each one sends a message in your shop's voice at the right moment, so you don't have to remember.</p>
    <div class="auto-grid">
      ${autos.map((a) => html`
        <article class="auto glass enter ${a.enabled ? "is-on" : ""}">
          <header>
            <div><h3>${a.name}</h3><p class="muted small">${a.trigger}</p></div>
            <label class="switch"><input type="checkbox" role="switch" data-id="${a.id}" ${a.enabled ? "checked" : ""} aria-label="${a.name}"><span></span></label>
          </header>
          <p>${a.description}</p>
          <div class="msg in example"><p>${EXAMPLES[a.id] || ""}</p></div>
          <p class="muted small">${a.sent.toLocaleString("en-GB")} sent so far</p>
        </article>`)}
    </div>`);

  page.addEventListener("change", async (e) => {
    const input = e.target.closest("[data-id]");
    if (!input) return;
    const card = input.closest(".auto");
    card.classList.toggle("is-on", input.checked);
    animate(card, { scale: [1, 1.015, 1] }, { duration: 0.3 });
    try {
      const a = await api.put(`/api/automations/${input.dataset.id}`, { enabled: input.checked });
      toast(`${a.name} ${a.enabled ? "turned on" : "turned off"}`);
      refresh();
    } catch (ex) {
      input.checked = !input.checked;
      card.classList.toggle("is-on", input.checked);
      toast(ex.message, "error");
    }
  });
}
