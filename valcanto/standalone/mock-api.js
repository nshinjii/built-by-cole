// VALCANTO in one file: the API runs in the browser instead of on a server.
// This follows ../shared/README.md the same way python/app and rust/src do, and keeps
// each account's shop in localStorage. Used only by the single-file build.
(() => {
  const SEED = window.VALCANTO_SEED;
  const AI = window.VALCANTO_AI;
  const KEY = "valcanto-standalone-v1";
  const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const PLANS = [
    { id: "free", name: "Free", price: 0, clients: 50, ai: 25 },
    { id: "starter", name: "Starter", price: 19, clients: 500, ai: 300 },
    { id: "pro", name: "Pro", price: 49, clients: null, ai: 2000 },
    { id: "business", name: "Business", price: 99, clients: null, ai: null },
  ];

  class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }

  // storage --------------------------------------------------------------------
  let memory = null;
  const load = () => {
    if (memory) return memory;
    try { memory = JSON.parse(localStorage.getItem(KEY)) || null; } catch { memory = null; }
    // Some browsers drop localStorage for files opened from disk; window.name survives a reload.
    if (!memory && window.name.startsWith(KEY + ":")) { try { memory = JSON.parse(window.name.slice(KEY.length + 1)); } catch { memory = null; } }
    return (memory ||= { users: [], session: null, workspaces: {}, nextUser: 1 });
  };
  const persist = () => {
    const json = JSON.stringify(memory);
    window.name = KEY + ":" + json;
    try { localStorage.setItem(KEY, json); } catch { /* private mode: window.name still has it */ }
  };

  // time -----------------------------------------------------------------------
  const pad = (n) => String(n).padStart(2, "0");
  const now = () => { const d = new Date(); d.setSeconds(0, 0); return d; };
  const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmtDt = (d) => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const addMinutes = (d, n) => new Date(d.getTime() + n * 60000);
  const parseYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const daysBetween = (a, b) => Math.round((parseYmd(a) - parseYmd(b)) / 864e5);
  const weekday = (d) => (d.getDay() + 6) % 7;
  const at = (day, time) => { const [h, m] = time.split(":").map(Number); return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m); };
  function parseDt(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(typeof s === "string" ? s : "");
    const d = m && new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
    if (!d || d.getMonth() !== m[2] - 1 || d.getDate() !== +m[3] || +m[4] > 23 || +m[5] > 59)
      throw new ApiError(400, "Use a start time like 2026-12-24T10:30.");
    return d;
  }

  // helpers --------------------------------------------------------------------
  const planInfo = (id) => PLANS.find((p) => p.id === id);
  const plural = (n, w) => (n === 1 ? `${n} ${w}` : `${n} ${w}s`);
  const firstName = (name) => name.split(/\s+/).filter(Boolean)[0] || name;
  const byKey = (f, desc = false) => (a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1); };
  const find = (items, id, what) => { const it = items.find((i) => i.id === id); if (!it) throw new ApiError(404, `That ${what} doesn't exist.`); return it; };
  const nextId = (ws) => ++ws.next_id;
  const log = (ws, text) => { ws.activity.unshift({ at: fmtDt(now()), text }); ws.activity.length = Math.min(ws.activity.length, 50); };
  const clientName = (ws, id) => ws.clients.find((c) => c.id === id)?.name ?? "Deleted client";
  const staffFirst = (ws, id) => { const s = ws.staff.find((s) => s.id === id); return s ? firstName(s.name) : "That team member"; };

  function seedWorkspace(business) {
    const s = structuredClone(SEED), n = now(), t = today();
    if (business) s.business.name = business;
    for (const c of s.clients) { c.created = ymd(addDays(t, -c.created_days_ago)); delete c.created_days_ago; }
    const prices = Object.fromEntries(s.services.map((x) => [x.id, x.price]));
    for (const b of s.bookings) { b.price = prices[b.service_id]; b.start = `${ymd(addDays(t, b.day))}T${b.time}`; delete b.day; delete b.time; }
    for (const cv of s.conversations) for (const m of cv.messages) { m.at = fmtDt(addMinutes(n, -m.minutes_ago)); delete m.minutes_ago; }
    for (const a of s.activity) { a.at = fmtDt(addMinutes(n, -a.minutes_ago)); delete a.minutes_ago; }
    for (const c of s.campaigns) { c.sent_at = ymd(addDays(t, -c.days_ago)); delete c.days_ago; }
    for (const p of s.posts) { p.date = ymd(addDays(t, -p.days_ago)); delete p.days_ago; }
    s.usage = { month: ymd(t).slice(0, 7), ai: 0 };
    s.next_id = 1000;
    return s;
  }

  function clientSummary(ws, c) {
    const done = ws.bookings.filter((b) => b.client_id === c.id && b.status === "done");
    const t = ymd(today());
    const upcoming = ws.bookings.filter((b) => b.client_id === c.id && b.status === "booked" && b.start.slice(0, 10) >= t).map((b) => b.start).sort();
    return {
      ...c,
      visits: done.length,
      last_visit: done.reduce((m, b) => (m === null || b.start.slice(0, 10) > m ? b.start.slice(0, 10) : m), null),
      total_spend: done.reduce((a, b) => a + b.price, 0),
      next_booking: upcoming[0] ?? null,
    };
  }

  function enrich(ws, b) {
    const client = ws.clients.find((c) => c.id === b.client_id);
    const staff = ws.staff.find((s) => s.id === b.staff_id);
    const svc = ws.services.find((s) => s.id === b.service_id);
    return {
      id: b.id, client_id: b.client_id, client_name: client ? client.name : "Deleted client",
      staff_id: b.staff_id, staff_name: staff ? staff.name : "",
      service_id: b.service_id, service_name: svc ? svc.name : "",
      start: b.start, duration: b.duration || (svc ? svc.duration : 30), price: b.price, status: b.status,
    };
  }

  function clashes(ws, staffId, start, duration, ignore = null) {
    const end = addMinutes(start, duration);
    return ws.bookings.some((b) => {
      if (b.id === ignore || b.staff_id !== staffId || b.status === "cancelled") return false;
      const bs = parseDt(b.start), be = addMinutes(bs, enrich(ws, b).duration);
      return start < be && bs < end;
    });
  }

  function nextFreeSlot(ws, staffId) {
    const n = now();
    const rounded = addMinutes(n, (60 - n.getMinutes()) % 15);
    for (let offset = 0; offset < 14; offset++) {
      const day = addDays(today(), offset);
      const h = ws.business.hours[weekday(day)];
      const open = at(day, h.open), close = at(day, h.close);
      let t = offset === 0 && rounded > open ? rounded : open;
      while (addMinutes(t, 30) <= close) {
        if (!clashes(ws, staffId, t, 30)) {
          const label = offset === 0 ? "today" : offset === 1 ? "tomorrow" : WEEKDAYS[weekday(day)];
          return `${label} at ${hm(t)}`;
        }
        t = addMinutes(t, 15);
      }
    }
    return "later this week";
  }

  function quietestDay(ws) {
    let best = null;
    for (let offset = 1; offset < 8; offset++) {
      const day = ymd(addDays(today(), offset));
      const k = ws.bookings.filter((b) => b.status !== "cancelled" && b.start.slice(0, 10) === day).length;
      if (!best || k < best[1]) best = [day, k];
    }
    return [parseYmd(best[0]), best[1]];
  }

  function overdueClients(ws) {
    const t = ymd(today());
    const out = [];
    for (const c of ws.clients) {
      const s = clientSummary(ws, c);
      if (s.last_visit && !s.next_booking) {
        const days = daysBetween(t, s.last_visit);
        if (days > 42) out.push({ id: c.id, name: c.name, days_since: days, last_visit: s.last_visit, phone: c.phone });
      }
    }
    return out.sort(byKey((x) => -x.days_since));
  }

  function audienceCount(ws, audience) {
    const t = ymd(today());
    if (audience === "all") return ws.clients.length;
    if (audience === "overdue") return overdueClients(ws).length;
    if (audience === "vip") return ws.clients.filter((c) => c.tags.includes("VIP")).length;
    if (audience === "new") return ws.clients.filter((c) => daysBetween(t, c.created) <= 30).length;
    throw new ApiError(400, "Choose an audience: all, overdue, vip or new.");
  }

  const sortConversations = (ws) => [...ws.conversations].sort(byKey((cv) => (cv.messages.length ? cv.messages.at(-1).at : ""), true));

  function dashboard(ws) {
    const tD = today(), t = ymd(tD);
    const done = ws.bookings.filter((b) => b.status === "done");
    const series = [];
    for (let o = 13; o >= 0; o--) {
      const day = ymd(addDays(tD, -o));
      series.push({ date: day, amount: done.filter((b) => b.start.slice(0, 10) === day).reduce((a, b) => a + b.price, 0) });
    }
    const todays = ws.bookings.filter((b) => b.status !== "cancelled" && b.start.slice(0, 10) === t).map((b) => enrich(ws, b)).sort(byKey((b) => b.start));
    let recent = 0, rebooked = 0;
    for (const c of ws.clients) {
      const s = clientSummary(ws, c);
      if (s.last_visit && daysBetween(t, s.last_visit) <= 60) { recent++; if (s.next_booking) rebooked++; }
    }
    const overdue = overdueClients(ws);
    const suggestions = [];
    const unread = sortConversations(ws).filter((cv) => cv.unread);
    if (unread.length) {
      const names = unread.slice(0, 2).map((cv) => firstName(clientName(ws, cv.client_id)));
      suggestions.push({ id: "inbox", title: `Reply to ${plural(unread.length, "message")}`,
        body: `${names.join(" and ")} ${names.length === 1 ? "is" : "are"} waiting. VALCANTO has replies ready.`, action: "inbox" });
    }
    if (overdue.length) suggestions.push({ id: "winback", title: `Win back ${plural(overdue.length, "client")}`,
      body: "They're past their usual visit. Send them a \"We miss you\" offer?", action: "campaign:winback" });
    const [qday, k] = quietestDay(ws);
    suggestions.push({ id: "quiet", title: `Fill ${WEEKDAYS[weekday(qday)]}'s empty chairs`,
      body: (k ? `Only ${plural(k, "booking")} so far.` : "Nothing booked yet.") + " A quiet-day offer usually fills 4 to 6 slots.",
      action: "campaign:quiet_day" });
    const week = new Set([0, 1, 2, 3, 4, 5, 6].map((i) => ymd(addDays(tD, i)).slice(5)));
    const bdays = ws.clients.filter((c) => week.has(c.birthday)).length;
    if (bdays) suggestions.push({ id: "birthdays", title: `${plural(bdays, "birthday")} this week`,
      body: "Turn on Birthday treat to send 20% off automatically.", action: "automations" });
    const month = t.slice(0, 7);
    return {
      stats: {
        revenue_week: done.filter((b) => { const d = daysBetween(t, b.start.slice(0, 10)); return d >= 0 && d <= 6; }).reduce((a, b) => a + b.price, 0),
        bookings_today: todays.length,
        rebook_rate: recent ? Math.floor((rebooked * 100) / recent) : 0,
        new_clients_month: ws.clients.filter((c) => c.created.slice(0, 7) === month).length,
      },
      revenue_series: series, today: todays, overdue: overdue.slice(0, 6), overdue_count: overdue.length,
      suggestions, activity: ws.activity.slice(0, 8),
    };
  }

  function useAi(ws, planId) {
    const month = ymd(today()).slice(0, 7);
    if (ws.usage.month !== month) ws.usage = { month, ai: 0 };
    const p = planInfo(planId);
    if (p.ai !== null && ws.usage.ai >= p.ai) throw new ApiError(403, `You've used all ${p.ai} AI drafts on the ${p.name} plan this month. Upgrade for more.`);
    ws.usage.ai++;
  }

  const csvField = (v) => { const s = v === null || v === undefined ? "" : String(v); return /[,"\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  const toCsv = (header, rows) => [header, ...rows].map((r) => r.map(csvField).join(",") + "\r\n").join("");

  // the writing engine -----------------------------------------------------------
  const fill = (tpl, values) => { for (const [k, v] of Object.entries(values)) tpl = tpl.replaceAll(`{${k}}`, String(v)); return tpl.replaceAll("..", "."); };
  const normalise = (t) => t.toLowerCase().replaceAll("&", "and");
  const city = (ws) => { const last = ws.business.address.split(",").at(-1).trim(); return last ? last.split(/\s+/)[0] : ""; };

  function aiReply(ws, cv, variant) {
    const client = ws.clients.find((c) => c.id === cv.client_id);
    const fromClient = cv.messages.filter((m) => m.from === "client");
    const text = ((fromClient.length ? fromClient : cv.messages.length ? cv.messages : [{ body: "" }]).at(-1).body).toLowerCase();
    const intent = AI.reply.intents.find((it) => it.keywords.some((k) => text.includes(k)))?.id ?? "default";
    const tone = ws.business.tone || "friendly";
    const options = AI.reply.templates[intent][tone] || AI.reply.templates[intent].friendly;
    const staffId = client && ws.staff.some((s) => s.id === client.preferred_staff) ? client.preferred_staff : ws.staff[0].id;
    const norm = normalise(text);
    let matched = ws.services.filter((s) => norm.includes(normalise(s.name)));
    if (!matched.length) matched = ws.services.slice(0, 3);
    const mentioned = WEEKDAYS.findIndex((d) => text.includes(d.toLowerCase()));
    let hours;
    if (mentioned >= 0) { const h = ws.business.hours[mentioned]; hours = `on ${WEEKDAYS[mentioned]} from ${h.open} to ${h.close}`; }
    else { const h = ws.business.hours[weekday(today())]; hours = `today from ${h.open} to ${h.close}`; }
    const values = {
      first_name: client ? firstName(client.name) : "there", business: ws.business.name, staff: staffFirst(ws, staffId),
      booking_link: ws.business.booking_link, phone: ws.business.phone,
      price_list: matched.map((s) => `${s.name} is £${s.price}`).join(", "), hours,
    };
    const tpl = options[variant % options.length];
    if (tpl.includes("{next_slot}")) values.next_slot = nextFreeSlot(ws, staffId);
    return fill(tpl, values);
  }

  function aiCampaign(ws, goal, audience, variant) {
    const g = AI.campaign.goals[goal];
    if (!g) throw new ApiError(400, "Choose a goal: winback, quiet_day, new_service or holiday.");
    const count = audienceCount(ws, audience);
    const [day] = quietestDay(ws);
    const values = { business: ws.business.name, booking_link: ws.business.booking_link, offer: AI.campaign.offers[goal], day: WEEKDAYS[weekday(day)] };
    return { name: fill(g.name, values), message: fill(g.templates[variant % g.templates.length], values), audience_count: count };
  }

  function aiContent(ws, platform, topic, variant) {
    const p = AI.content.platforms[platform];
    if (!p) throw new ApiError(400, "Choose a platform: instagram, tiktok, facebook or google.");
    topic = (topic || "").trim();
    if (topic.length < 1 || topic.length > 120) throw new ApiError(400, "Tell VALCANTO what the post is about (up to 120 characters).");
    const town = city(ws);
    let caption = fill(p.templates[variant % p.templates.length], { topic, business: ws.business.name, city: town, phone: ws.business.phone, booking_link: ws.business.booking_link });
    caption = caption.slice(0, 1).toUpperCase() + caption.slice(1);
    const tags = [...AI.content.base_tags];
    const slug = topic.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 24);
    if (slug) tags.push(`#${slug}`);
    tags.push(`#${town.toLowerCase()}barber`, p.tag);
    const ideas = AI.content.ideas, start = (variant * 3) % ideas.length;
    return { caption, hashtags: tags, ideas: [0, 1, 2].map((i) => ideas[(start + i) % ideas.length]) };
  }

  // accounts ---------------------------------------------------------------------
  async function hash(password) {
    try {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("valcanto:" + password));
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    } catch { return "plain:" + password; }
  }
  const publicUser = (u) => ({ name: u.name, email: u.email, plan: u.plan });
  const validEmail = (e) => { if ((e.match(/@/g) || []).length !== 1) return false; const [l, d] = e.split("@"); return !!l && d.includes(".") && !d.startsWith(".") && !d.endsWith("."); };
  function createUser(db, name, email, password, ws) {
    if (db.users.some((u) => u.email === email)) return null;
    const u = { id: db.nextUser++, name, email, password, plan: "free" };
    db.users.push(u); db.workspaces[u.id] = ws;
    return u;
  }

  // routes ------------------------------------------------------------------------
  const intArg = (v) => { const n = Number(v); return Number.isInteger(n) ? n : NaN; };
  const CLIENT_FIELDS = { name: "", phone: "", email: "", tags: [], notes: "", preferred_staff: 1, birthday: "" };
  function cleanClient(body, base) {
    const out = { ...base };
    for (const [k, def] of Object.entries(CLIENT_FIELDS)) {
      if (k in body) {
        let v = body[k];
        if (k === "tags") v = (v || []).map((x) => String(x).trim()).filter(Boolean);
        else if (k === "preferred_staff") v = parseInt(v || 1, 10);
        else v = String(v ?? "").trim();
        out[k] = v;
      } else if (!(k in out)) out[k] = structuredClone(def);
    }
    if (!out.name) throw new ApiError(400, "Give the client a name.");
    return out;
  }
  function checkRefs(ws, clientId, staffId, serviceId) {
    if (!ws.clients.some((c) => c.id === clientId)) throw new ApiError(400, "Pick a client for this booking.");
    if (!ws.staff.some((s) => s.id === staffId)) throw new ApiError(400, "Pick who's doing this booking.");
    const svc = ws.services.find((s) => s.id === serviceId);
    if (!svc) throw new ApiError(400, "Pick a service for this booking.");
    return svc;
  }
  function convoOut(ws, cv, full) {
    const out = { id: cv.id, client_id: cv.client_id, client_name: clientName(ws, cv.client_id), channel: cv.channel, unread: cv.unread };
    if (full) { const c = ws.clients.find((c) => c.id === cv.client_id); out.messages = cv.messages; out.client = c ? clientSummary(ws, c) : null; }
    else out.last = cv.messages.at(-1) ?? null;
    return out;
  }
  function planOut(ws, planId) {
    const p = planInfo(planId), month = ymd(today()).slice(0, 7);
    return { plan: planId, plans: PLANS, usage: { clients: ws.clients.length, ai: ws.usage.month === month ? ws.usage.ai : 0 }, limits: { clients: p.clients, ai: p.ai } };
  }
  const profileOut = (ws) => ({ business: ws.business, staff: ws.staff, services: ws.services });

  const routes = [];
  const route = (method, pattern, fn, status = 200) => routes.push({ method, re: new RegExp("^" + pattern.replace(/:\w+/g, "([^/]+)") + "$"), fn, status, open: pattern.startsWith("/api/auth/") });

  route("POST", "/api/auth/signup", async ({ db, body }) => {
    const name = String(body.name || "").trim(), email = String(body.email || "").trim().toLowerCase(), pw = String(body.password || ""), business = String(body.business || "").trim();
    if (!name) throw new ApiError(400, "Enter your name.");
    if (!validEmail(email)) throw new ApiError(400, "Enter an email address like you@yourshop.com.");
    if (pw.length < 8) throw new ApiError(400, "Use a password with at least 8 characters.");
    const u = createUser(db, name, email, await hash(pw), seedWorkspace(business || null));
    if (!u) throw new ApiError(409, "An account with that email already exists.");
    db.session = u.id;
    return { user: publicUser(u) };
  }, 201);
  route("POST", "/api/auth/signin", async ({ db, body }) => {
    const email = String(body.email || "").trim().toLowerCase();
    const u = db.users.find((u) => u.email === email);
    if (!u || u.password !== (await hash(String(body.password || "")))) throw new ApiError(401, "That email and password don't match.");
    db.session = u.id;
    return { user: publicUser(u) };
  });
  route("POST", "/api/auth/demo", ({ db }) => {
    // One guest shop per browser: trying the demo again starts it fresh.
    let u = db.users.find((u) => u.email === "guest@demo.valcanto.app");
    if (u) { db.workspaces[u.id] = seedWorkspace(null); u.plan = "free"; }
    else u = createUser(db, "Guest", "guest@demo.valcanto.app", "", seedWorkspace(null));
    db.session = u.id;
    return { user: publicUser(u) };
  }, 201);
  route("POST", "/api/auth/signout", ({ db }) => { db.session = null; return { ok: true }; });
  route("GET", "/api/me", ({ user, ws }) => ({ user: publicUser(user), business: { name: ws.business.name } }));
  route("GET", "/api/dashboard", ({ ws }) => dashboard(ws));

  route("GET", "/api/clients", ({ ws, query }) => {
    const q = (query.get("q") || "").trim().toLowerCase();
    let rows = ws.clients.map((c) => clientSummary(ws, c));
    if (q) rows = rows.filter((r) => [r.name, r.phone, r.email, ...r.tags].join(" ").toLowerCase().includes(q));
    return rows.sort(byKey((r) => r.name));
  });
  route("POST", "/api/clients", ({ ws, user, body }) => {
    const p = planInfo(user.plan);
    if (p.clients !== null && ws.clients.length >= p.clients) throw new ApiError(403, `Your ${p.name} plan includes ${p.clients} clients. Upgrade to add more.`);
    const c = cleanClient(body, { id: nextId(ws), created: ymd(today()) });
    ws.clients.push(c);
    log(ws, `New client ${c.name} added`);
    return clientSummary(ws, c);
  }, 201);
  route("GET", "/api/clients/:id", ({ ws, params }) => {
    const id = intArg(params[0]), c = find(ws.clients, id, "client");
    const history = ws.bookings.filter((b) => b.client_id === id).map((b) => enrich(ws, b)).sort(byKey((b) => b.start, true));
    return { ...clientSummary(ws, c), bookings: history, conversation_id: ws.conversations.find((cv) => cv.client_id === id)?.id ?? null };
  });
  route("PUT", "/api/clients/:id", ({ ws, params, body }) => {
    const c = find(ws.clients, intArg(params[0]), "client");
    Object.assign(c, cleanClient(body, c));
    return clientSummary(ws, c);
  });
  route("DELETE", "/api/clients/:id", ({ ws, params }) => {
    const id = intArg(params[0]); find(ws.clients, id, "client");
    ws.clients = ws.clients.filter((c) => c.id !== id);
    ws.bookings = ws.bookings.filter((b) => b.client_id !== id);
    ws.conversations = ws.conversations.filter((cv) => cv.client_id !== id);
    return { ok: true };
  });

  route("GET", "/api/bookings", ({ ws, query }) => {
    const lo = query.get("from") ?? "", hi = query.get("to") ?? "9999-12-31";
    return ws.bookings.filter((b) => lo <= b.start.slice(0, 10) && b.start.slice(0, 10) <= hi).map((b) => enrich(ws, b)).sort(byKey((b) => b.start));
  });
  route("POST", "/api/bookings", ({ ws, body }) => {
    const svc = checkRefs(ws, body.client_id, body.staff_id, body.service_id);
    const start = parseDt(body.start);
    if (clashes(ws, body.staff_id, start, svc.duration)) throw new ApiError(409, `${staffFirst(ws, body.staff_id)} is already booked at that time.`);
    const b = { id: nextId(ws), client_id: body.client_id, staff_id: body.staff_id, service_id: svc.id, start: fmtDt(start), status: "booked", price: svc.price };
    ws.bookings.push(b);
    log(ws, `${clientName(ws, b.client_id)} booked a ${svc.name.toLowerCase()} with ${staffFirst(ws, b.staff_id)}`);
    return enrich(ws, b);
  }, 201);
  route("PUT", "/api/bookings/:id", ({ ws, params, body }) => {
    const b = find(ws.bookings, intArg(params[0]), "booking");
    const nb = { ...b };
    if ("start" in body) nb.start = fmtDt(parseDt(body.start));
    if ("staff_id" in body) nb.staff_id = body.staff_id;
    if ("service_id" in body) nb.service_id = body.service_id;
    if ("status" in body) {
      if (!["booked", "done", "no_show", "cancelled"].includes(body.status)) throw new ApiError(400, "Status must be booked, done, no_show or cancelled.");
      nb.status = body.status;
    }
    const svc = checkRefs(ws, nb.client_id, nb.staff_id, nb.service_id);
    nb.price = nb.service_id !== b.service_id ? svc.price : b.price;
    const moved = nb.start !== b.start || nb.staff_id !== b.staff_id || nb.service_id !== b.service_id;
    if (moved && nb.status !== "cancelled" && clashes(ws, nb.staff_id, parseDt(nb.start), svc.duration, b.id))
      throw new ApiError(409, `${staffFirst(ws, nb.staff_id)} is already booked at that time.`);
    if (nb.start !== b.start) { const w = parseDt(nb.start); log(ws, `Moved ${clientName(ws, b.client_id)}'s booking to ${WEEKDAYS[weekday(w)]} ${hm(w)}`); }
    Object.assign(b, nb);
    return enrich(ws, b);
  });
  route("DELETE", "/api/bookings/:id", ({ ws, params }) => {
    const id = intArg(params[0]); find(ws.bookings, id, "booking");
    ws.bookings = ws.bookings.filter((b) => b.id !== id);
    return { ok: true };
  });

  route("GET", "/api/conversations", ({ ws }) => sortConversations(ws).map((cv) => convoOut(ws, cv, false)));
  route("GET", "/api/conversations/:id", ({ ws, params }) => { const cv = find(ws.conversations, intArg(params[0]), "conversation"); cv.unread = false; return convoOut(ws, cv, true); });
  route("POST", "/api/conversations/:id/messages", ({ ws, params, body }) => {
    const cv = find(ws.conversations, intArg(params[0]), "conversation");
    const text = String(body.body || "").trim();
    if (!text) throw new ApiError(400, "Write a message before sending.");
    cv.messages.push({ from: "shop", body: text, at: fmtDt(now()) });
    cv.unread = false;
    return convoOut(ws, cv, true);
  });
  route("POST", "/api/ai/reply", ({ ws, user, body }) => {
    const cv = find(ws.conversations, body.conversation_id, "conversation");
    useAi(ws, user.plan);
    return { draft: aiReply(ws, cv, parseInt(body.variant || 0, 10)) };
  });

  route("GET", "/api/automations", ({ ws }) => ws.automations);
  route("PUT", "/api/automations/:id", ({ ws, params, body }) => {
    const a = find(ws.automations, intArg(params[0]), "automation");
    a.enabled = !!body.enabled;
    log(ws, `${a.name} turned ${a.enabled ? "on" : "off"}`);
    return a;
  });

  route("GET", "/api/campaigns", ({ ws }) => [...ws.campaigns].sort(byKey((c) => -c.id)));
  route("POST", "/api/campaigns", ({ ws, body }) => {
    const name = String(body.name || "").trim(), message = String(body.message || "").trim(), audience = String(body.audience || "");
    if (!name || !message) throw new ApiError(400, "Give the campaign a name and a message.");
    audienceCount(ws, audience);
    const c = { id: nextId(ws), name, audience, message, status: "draft", sent_at: null, sent_count: 0, bookings: 0 };
    ws.campaigns.push(c);
    return c;
  }, 201);
  route("POST", "/api/campaigns/:id/send", ({ ws, params }) => {
    const c = find(ws.campaigns, intArg(params[0]), "campaign");
    if (c.status === "sent") throw new ApiError(400, "This campaign has already been sent.");
    Object.assign(c, { status: "sent", sent_at: ymd(today()), sent_count: audienceCount(ws, c.audience) });
    log(ws, `Campaign "${c.name}" sent to ${plural(c.sent_count, "client")}`);
    return c;
  });
  route("POST", "/api/ai/campaign", ({ ws, user, body }) => {
    const goal = String(body.goal || ""), audience = String(body.audience || "");
    if (!AI.campaign.goals[goal]) throw new ApiError(400, "Choose a goal: winback, quiet_day, new_service or holiday.");
    audienceCount(ws, audience);
    useAi(ws, user.plan);
    return aiCampaign(ws, goal, audience, parseInt(body.variant || 0, 10));
  });

  route("POST", "/api/ai/content", ({ ws, user, body }) => {
    const platform = String(body.platform || ""), topic = String(body.topic || "");
    if (!AI.content.platforms[platform]) throw new ApiError(400, "Choose a platform: instagram, tiktok, facebook or google.");
    if (topic.trim().length < 1 || topic.trim().length > 120) throw new ApiError(400, "Tell VALCANTO what the post is about (up to 120 characters).");
    useAi(ws, user.plan);
    return aiContent(ws, platform, topic, parseInt(body.variant || 0, 10));
  });
  route("GET", "/api/posts", ({ ws }) => [...ws.posts].sort(byKey((p) => -p.id)));
  route("POST", "/api/posts", ({ ws, body }) => {
    const platform = String(body.platform || ""), caption = String(body.caption || "").trim(), status = String(body.status || "draft");
    if (!AI.content.platforms[platform] || !caption) throw new ApiError(400, "A post needs a platform and a caption.");
    if (!["draft", "scheduled", "published"].includes(status)) throw new ApiError(400, "Status must be draft, scheduled or published.");
    const p = { id: nextId(ws), platform, caption, hashtags: (body.hashtags || []).map(String), status, date: String(body.date || ymd(today())) };
    ws.posts.push(p);
    return p;
  }, 201);
  route("DELETE", "/api/posts/:id", ({ ws, params }) => {
    const id = intArg(params[0]); find(ws.posts, id, "post");
    ws.posts = ws.posts.filter((p) => p.id !== id);
    return { ok: true };
  });

  route("GET", "/api/profile", ({ ws }) => profileOut(ws));
  route("PUT", "/api/profile", ({ ws, body }) => {
    if ("business" in body) {
      const biz = { ...ws.business, ...(body.business || {}) };
      if (!String(biz.name || "").trim()) throw new ApiError(400, "Your business needs a name.");
      if (!["friendly", "professional", "laid_back"].includes(biz.tone)) throw new ApiError(400, "Tone must be friendly, professional or laid_back.");
      if ((biz.hours || []).length !== 7) throw new ApiError(400, "Opening hours need all seven days.");
      ws.business = biz;
    }
    if ("staff" in body) { if (!body.staff?.length) throw new ApiError(400, "Keep at least one team member."); ws.staff = body.staff; }
    if ("services" in body) { if (!body.services?.length) throw new ApiError(400, "Keep at least one service."); ws.services = body.services; }
    return profileOut(ws);
  });
  route("GET", "/api/plan", ({ ws, user }) => planOut(ws, user.plan));
  route("PUT", "/api/plan", ({ ws, user, body }) => {
    const id = String(body.plan || "");
    if (!planInfo(id)) throw new ApiError(400, "Choose a plan: free, starter, pro or business.");
    user.plan = id;
    log(ws, `Switched to the ${planInfo(id).name} plan`);
    return planOut(ws, id);
  });

  const exportClients = (ws) => toCsv(["name", "phone", "email", "tags", "visits", "last_visit", "total_spend", "notes"],
    [...ws.clients].sort(byKey((c) => c.name)).map((c) => clientSummary(ws, c)).map((r) => [r.name, r.phone, r.email, r.tags.join("; "), r.visits, r.last_visit, r.total_spend, r.notes]));
  const exportBookings = (ws) => toCsv(["date", "time", "client", "service", "staff", "price", "status"],
    ws.bookings.map((b) => enrich(ws, b)).sort(byKey((b) => b.start)).map((b) => [b.start.slice(0, 10), b.start.slice(11), b.client_name, b.service_name, b.staff_name, b.price, b.status]));
  route("GET", "/api/export/clients.csv", ({ ws }) => ({ csv: exportClients(ws) }));
  route("GET", "/api/export/bookings.csv", ({ ws }) => ({ csv: exportBookings(ws) }));

  // fetch ----------------------------------------------------------------------------
  async function handle(method, url, bodyText) {
    const db = load();
    const r = routes.find((r) => r.method === method && r.re.test(url.pathname));
    if (!r) throw new ApiError(404, "Not found.");
    const params = url.pathname.match(r.re).slice(1);
    let body = {};
    if (bodyText) { try { body = JSON.parse(bodyText); } catch { throw new ApiError(400, "Send JSON."); } }
    const user = db.users.find((u) => u.id === db.session);
    if (!r.open && !user) throw new ApiError(401, "Sign in to continue.");
    const ws = user && db.workspaces[user.id];
    const out = await r.fn({ db, user, ws, params, body: body || {}, query: url.searchParams });
    persist();
    return [r.status, out];
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, "http://valcanto.local");
    if (!url.pathname.startsWith("/api/")) return realFetch(input, init);
    await new Promise((r) => setTimeout(r, 60 + Math.random() * 90)); // feels like a real server
    const method = (init.method || "GET").toUpperCase();
    try {
      const [status, data] = await handle(method, url, init.body);
      return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
    } catch (err) {
      if (!(err instanceof ApiError)) console.error(err);
      const status = err instanceof ApiError ? err.status : 500;
      return new Response(JSON.stringify({ error: err instanceof ApiError ? err.message : "Something went wrong. Try again in a moment." }), { status, headers: { "Content-Type": "application/json" } });
    }
  };

  window.VALCANTO_CSV = (name) => {
    const db = load(), user = db.users.find((u) => u.id === db.session);
    if (!user) return null;
    const ws = db.workspaces[user.id];
    return name === "clients" ? exportClients(ws) : exportBookings(ws);
  };
  window.VALCANTO_SIGNED_IN = () => { const db = load(); return db.users.some((u) => u.id === db.session); };
})();
