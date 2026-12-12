// Today: the numbers that matter, today's chairs, and what VALCANTO suggests.
import { api } from "./api.js";
import { $, $$, html, mount, icon, money, countUp, avatar, time, ago, parseDate, dayName, toast, statusLabel, animate, longDate } from "./ui.js";

const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };

// The chart is drawn at the figure's real pixel size, so text stays crisp and the
// bars fill whatever height the grid gives the card. It redraws on resize.
function bars(series, W, H) {
  const max = Math.max(...series.map((d) => d.amount), 1);
  const ceil = Math.ceil(max / 100) * 100;
  const padL = 36, padB = 24, gap = 2;
  const bw = (W - padL) / series.length;
  const y = (v) => (H - padB) - ((H - padB - 8) * v) / ceil;
  const ticks = [0, ceil / 2, ceil];
  return html`
    <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Takings for the last 14 days. Highest ${money(max)}.">
      ${ticks.map((t) => html`<g class="tick"><line x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text x="${padL - 8}" y="${y(t) + 4}" text-anchor="end">${t ? "£" + t : "0"}</text></g>`)}
      ${series.map((d, i) => {
        const w = Math.min(bw * 0.64 - gap, 28);
        const x = padL + i * bw + (bw - w) / 2;
        const h = Math.max((H - padB) - y(d.amount), d.amount ? 4 : 0);
        const isToday = i === series.length - 1;
        const day = parseDate(d.date);
        return html`<g class="bar${isToday ? " today" : ""}" data-i="${i}" data-top="${H - padB - h}" tabindex="0" aria-label="${dayName(day)} ${day.getDate()}: ${money(d.amount)}">
          <rect class="hit" x="${padL + i * bw}" y="0" width="${bw}" height="${H - padB}"/>
          <path d="M${x},${H - padB} v${-Math.max(h - 4, 0)} q0,-4 4,-4 h${w - 8} q4,0 4,4 v${Math.max(h - 4, 0)} z" style="--d:${i * 0.03}s"/>
          ${i % 2 === 1 || isToday ? html`<text x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${isToday ? "Today" : dayName(day, "short").slice(0, 2) + " " + day.getDate()}</text>` : ""}
        </g>`;
      })}
    </svg>`;
}

function chart(series) {
  return html`
    <figure class="chart">
      <div class="plot"></div>
      <div class="tip glass" hidden></div>
      <table class="visually-hidden"><caption>Takings by day</caption><tr><th>Day</th><th>Takings</th></tr>${series.map((d) => html`<tr><td>${d.date}</td><td>${money(d.amount)}</td></tr>`)}</table>
    </figure>`;
}

function wireChart(fig, series) {
  const tip = $(".tip", fig);
  const plot = $(".plot", fig);
  let size = "";
  new ResizeObserver(() => {
    const W = Math.round(plot.clientWidth), H = Math.round(plot.clientHeight);
    if (!W || !H || `${W}x${H}` === size) return;
    if (size) fig.classList.add("drawn");
    size = `${W}x${H}`;
    mount(plot, bars(series, W, H));
  }).observe(plot);

  const show = (g) => {
    const d = series[+g.dataset.i];
    const day = parseDate(d.date);
    mount(tip, html`<strong>${money(d.amount)}</strong><span>${dayName(day)} ${day.getDate()}</span>`);
    tip.hidden = false;
    const r = g.querySelector("path").getBoundingClientRect();
    const f = fig.getBoundingClientRect();
    tip.style.left = `${Math.min(Math.max(r.left - f.left + r.width / 2, 50), f.width - 50)}px`;
    tip.style.top = `${Math.max(plot.offsetTop + +g.dataset.top - 8, 0)}px`;
    $$(".bar", fig).forEach((b) => b.classList.toggle("dim", b !== g));
  };
  const hide = () => { tip.hidden = true; $$(".bar", fig).forEach((b) => b.classList.remove("dim")); };
  fig.addEventListener("pointerover", (e) => { const g = e.target.closest(".bar"); if (g) show(g); });
  fig.addEventListener("focusin", (e) => { const g = e.target.closest(".bar"); if (g) show(g); });
  fig.addEventListener("focusout", hide);
  fig.addEventListener("pointerleave", hide);
}

export async function render(page, { me, go, refresh, runAction }) {
  const d = await api.get("/api/dashboard");
  const first = me.user.name.split(" ")[0];
  const week = d.revenue_series.slice(-7).reduce((a, b) => a + b.amount, 0);
  const prev = d.revenue_series.slice(0, 7).reduce((a, b) => a + b.amount, 0);
  const change = prev ? Math.round(((week - prev) / prev) * 100) : 0;
  const now = new Date();
  const nowStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  mount(page, html`
    <section class="dash-head enter">
      <div>
        <p class="muted">${longDate(now)}</p>
        <h2 class="display">${greeting()}, ${first}.</h2>
      </div>
      <div class="quick">
        <button class="btn" type="button" data-q="booking">${icon("calendar")}Book someone in</button>
        <button class="btn" type="button" data-q="client">${icon("plus")}Add client</button>
        <button class="btn" type="button" data-q="campaign">${icon("megaphone")}Send an offer</button>
        <button class="btn" type="button" data-q="post">${icon("sparkle")}Write a post</button>
      </div>
    </section>

    <section class="stats">
      <article class="stat glass enter"><h3>Takings this week</h3><p class="stat-num" data-count="${d.stats.revenue_week}" data-money>£0</p>
        <p class="stat-sub ${change >= 0 ? "up" : "down"}">${change >= 0 ? "Up" : "Down"} ${Math.abs(change)}% on last week</p></article>
      <article class="stat glass enter"><h3>Booked today</h3><p class="stat-num" data-count="${d.stats.bookings_today}">0</p>
        <p class="stat-sub">${d.today.filter((b) => b.start.slice(11) > nowStr).length} still to come</p></article>
      <article class="stat glass enter"><h3>Clients rebooked</h3><p class="stat-num"><span data-count="${d.stats.rebook_rate}">0</span>%</p>
        <p class="stat-sub">of everyone seen in the last 60 days</p></article>
      <article class="stat glass enter"><h3>New clients</h3><p class="stat-num" data-count="${d.stats.new_clients_month}">0</p>
        <p class="stat-sub">this month</p></article>
    </section>

    <div class="dash-grid">
      <section class="panel glass enter dash-chart" aria-labelledby="takings-title">
        <header class="panel-head"><h3 id="takings-title">Takings, last 14 days</h3><span class="muted">${money(week + prev)} total</span></header>
        ${chart(d.revenue_series)}
      </section>

      <section class="panel glass enter dash-suggest" aria-labelledby="suggest-title">
        <header class="panel-head"><h3 id="suggest-title">${icon("sparkle", "accent")} VALCANTO suggests</h3></header>
        <ul class="suggestions">
          ${d.suggestions.map((s) => html`<li><div><strong>${s.title}</strong><p>${s.body}</p></div>
            <button class="btn btn-small" type="button" data-action="${s.action}">${s.id === "inbox" ? "Open inbox" : s.id === "birthdays" ? "Set it up" : "Write it"}</button></li>`)}
        </ul>
      </section>

      <section class="panel glass enter dash-today" aria-labelledby="today-title">
        <header class="panel-head"><h3 id="today-title">Today's chairs</h3><a class="link" href="#calendar">Open calendar</a></header>
        ${d.today.length ? html`<ol class="schedule">
          ${d.today.map((b) => html`<li class="${b.start.slice(11) <= nowStr ? "past" : ""}" data-id="${b.id}">
            <time>${time(b.start)}</time>
            <span class="staff-line" style="--c: var(--staff-${b.staff_id}, var(--accent))"></span>
            <div><strong><a href="#clients/${b.client_id}">${b.client_name}</a></strong><span>${b.service_name} with ${b.staff_name.split(" ")[0]}</span></div>
            <span class="status s-${b.status}">${statusLabel[b.status]}</span>
            ${b.status === "booked" ? html`<button class="icon-btn" type="button" data-done="${b.id}" aria-label="Mark ${b.client_name} as done" title="Mark as done">${icon("check")}</button>` : ""}
          </li>`)}</ol>` : html`<p class="empty">Nobody's booked in today yet. Send a quiet-day offer to fill the chairs.</p>`}
      </section>

      <section class="panel glass enter dash-overdue" aria-labelledby="overdue-title">
        <header class="panel-head"><h3 id="overdue-title">Due a visit</h3><span class="muted">${d.overdue_count} clients</span></header>
        <ul class="people">
          ${d.overdue.map((c) => html`<li><a href="#clients/${c.id}">${avatar(c.name, "sm")}<span><strong>${c.name}</strong><small>Last in ${c.days_since} days ago</small></span></a></li>`)}
        </ul>
        ${d.overdue_count ? html`<button class="btn btn-block" type="button" data-action="campaign:winback">Send them a "We miss you" offer</button>` : ""}
      </section>

      <section class="panel glass enter dash-activity" aria-labelledby="activity-title">
        <header class="panel-head"><h3 id="activity-title">What's happened</h3></header>
        <ul class="activity">${d.activity.map((a) => html`<li><span>${a.text}</span><time>${ago(a.at)}</time></li>`)}</ul>
      </section>
    </div>`);

  $$("[data-count]", page).forEach((el) => countUp(el, +el.dataset.count, el.hasAttribute("data-money") ? money : String));
  wireChart($(".chart", page), d.revenue_series);

  page.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.action) runAction(b.dataset.action);
    if (b.dataset.q === "booking") (await import("./calendar.js")).newBooking({ onDone: () => go("dashboard") });
    if (b.dataset.q === "client") (await import("./clients.js")).addClient();
    if (b.dataset.q === "campaign") go("campaigns/new/quiet_day");
    if (b.dataset.q === "post") go("studio");
    if (b.dataset.done) {
      const res = await api.put(`/api/bookings/${b.dataset.done}`, { status: "done" });
      const li = b.closest("li");
      mount($(".status", li), statusLabel[res.status]);
      $(".status", li).className = "status s-done";
      animate(li, { scale: [1, 1.02, 1] }, { duration: 0.35 });
      b.remove();
      toast(`${res.client_name} marked as done`);
      refresh();
    }
  });
}
