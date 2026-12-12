// Export: download clients and bookings as spreadsheets, or copy the client list.
import { api } from "./api.js";
import { $, html, mount, icon, copy } from "./ui.js";

export async function render(page) {
  mount(page, html`
    <p class="lede-sm enter">Your data is yours. Download it whenever you like, on any plan. Files open in Excel, Numbers or Google Sheets.</p>
    <div class="export-grid">
      <article class="panel glass enter"><h3>Clients</h3><p class="muted">Names, contact details, tags, visits, spend and notes.</p>
        <div class="draft-actions"><a class="btn btn-primary" href="/api/export/clients.csv" download>${icon("download")}Download CSV</a><button class="btn" type="button" data-copy>${icon("copy")}Copy as text</button></div></article>
      <article class="panel glass enter"><h3>Bookings</h3><p class="muted">Every booking with date, time, client, service, team member, price and status.</p>
        <div class="draft-actions"><a class="btn btn-primary" href="/api/export/bookings.csv" download>${icon("download")}Download CSV</a></div></article>
    </div>`);
  $("[data-copy]", page).addEventListener("click", async () => {
    const clients = await api.get("/api/clients");
    copy(clients.map((c) => [c.name, c.phone, c.email].filter(Boolean).join("\t")).join("\n"), `Copied ${clients.length} clients`);
  });
}
