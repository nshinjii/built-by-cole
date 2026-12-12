// Inbox: every client conversation, with replies VALCANTO writes in the shop's voice.
import { api } from "./api.js";
import { $, $$, html, mount, icon, avatar, ago, time, relativeDay, toast, busy, animate, reduced, channelLabel, money } from "./ui.js";

const channelIcon = { sms: "phone", whatsapp: "send", instagram: "sparkle" };

async function typeInto(textarea, text) {
  textarea.value = "";
  if (reduced()) { textarea.value = text; return; }
  const words = text.split(" ");
  for (let i = 0; i < words.length; i++) {
    textarea.value += (i ? " " : "") + words[i];
    textarea.dispatchEvent(new Event("input"));
    await new Promise((r) => setTimeout(r, 28));
  }
}

function thread(cv) {
  let lastDay = "";
  return cv.messages.map((m) => {
    const day = relativeDay(m.at);
    const sep = day !== lastDay ? html`<p class="day-sep">${day}</p>` : "";
    lastDay = day;
    return html`${sep}<div class="msg ${m.from === "shop" ? "out" : "in"}"><p>${m.body}</p><time>${time(m.at)}</time></div>`;
  });
}

export async function render(page, { params, refresh }) {
  const convos = await api.get("/api/conversations");
  let activeId = params[0] ? +params[0] : window.innerWidth > 900 ? convos[0]?.id : null;

  mount(page, html`
    <div class="inbox ${activeId ? "has-active" : ""}">
      <section class="convos glass enter" aria-label="Conversations">
        <header class="panel-head"><h3>Messages</h3><span class="muted">${convos.filter((c) => c.unread).length} unread</span></header>
        <ul data-list></ul>
      </section>
      <section class="thread glass enter" aria-label="Conversation" data-thread></section>
      <aside class="client-side glass enter" data-side aria-label="Client details"></aside>
    </div>`);

  const drawList = () => mount($("[data-list]", page), convos.map((c) => html`
    <li><a href="#inbox/${c.id}" class="convo ${c.unread ? "unread" : ""} ${c.id === activeId ? "on" : ""}" data-id="${c.id}" ${c.id === activeId ? 'aria-current="true"' : ""}>
      ${avatar(c.client_name)}
      <span class="convo-text"><strong>${c.client_name}</strong><span>${c.last?.from === "shop" ? "You: " : ""}${c.last?.body || ""}</span></span>
      <span class="convo-meta"><time>${c.last ? ago(c.last.at) : ""}</time><span class="channel" title="${channelLabel[c.channel]}">${icon(channelIcon[c.channel])}</span></span>
    </a></li>`));
  drawList();

  async function open(id) {
    activeId = id;
    $(".inbox", page).classList.add("has-active");
    const cv = await api.get(`/api/conversations/${id}`);
    const listItem = convos.find((c) => c.id === id);
    if (listItem?.unread) { listItem.unread = false; refresh(); }
    drawList();
    let variant = 0;
    const box = $("[data-thread]", page);
    mount(box, html`
      <header class="thread-head">
        <a class="icon-btn mobile-back" href="#inbox" aria-label="Back to messages">${icon("chevronLeft")}</a>
        ${avatar(cv.client_name)}
        <div><strong>${cv.client_name}</strong><span class="muted small">${channelLabel[cv.channel]}</span></div>
      </header>
      <div class="messages" data-messages aria-live="polite">${thread(cv)}</div>
      <form class="composer" data-composer>
        <div class="ai-bar" data-ai-bar hidden><span>${icon("sparkle", "accent")}Written by VALCANTO in your shop's voice. Check it, then send.</span><button type="button" class="link" data-another>Try another</button></div>
        <label class="visually-hidden" for="reply">Reply to ${cv.client_name}</label>
        <textarea id="reply" rows="2" placeholder="Write a reply" data-reply></textarea>
        <div class="composer-actions">
          <button class="btn btn-ai" type="button" data-write>${icon("sparkle")}Write it for me</button>
          <button class="btn btn-primary" type="submit" data-send>${icon("send")}Send</button>
        </div>
        <p class="form-error" role="alert" hidden></p>
      </form>`);
    const msgs = $("[data-messages]", box);
    msgs.scrollTop = msgs.scrollHeight;

    const c = cv.client;
    mount($("[data-side]", page), c ? html`
      <div class="side-who">${avatar(c.name, "lg")}<strong>${c.name}</strong><span class="muted small">${c.phone}</span></div>
      <dl class="facts"><div><dt>Visits</dt><dd>${c.visits}</dd></div><div><dt>Spent</dt><dd>${money(c.total_spend)}</dd></div>
        <div><dt>Next</dt><dd>${c.next_booking ? `${relativeDay(c.next_booking)} ${time(c.next_booking)}` : "None"}</dd></div></dl>
      ${c.notes ? html`<p class="side-notes">${c.notes}</p>` : ""}
      <a class="btn btn-block" href="#clients/${c.id}">Open client record</a>` : "");

    const reply = $("[data-reply]", box);
    const err = $(".form-error", box);
    const write = async (btn) => {
      err.hidden = true;
      try {
        const { draft } = await busy(btn, "Writing", () => api.post("/api/ai/reply", { conversation_id: id, variant }));
        $("[data-ai-bar]", box).hidden = false;
        await typeInto(reply, draft);
        reply.focus();
        refresh();
      } catch (ex) { err.hidden = false; mount(err, ex.status === 403 ? html`${ex.message} <a href="#plans">See plans</a>` : ex.message); }
    };
    $("[data-write]", box).addEventListener("click", (e) => write(e.currentTarget));
    $("[data-another]", box).addEventListener("click", () => { variant += 1; write($("[data-write]", box)); });
    reply.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) $("[data-composer]", box).requestSubmit(); });
    $("[data-composer]", box).addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!reply.value.trim()) { err.hidden = false; err.textContent = "Write a message before sending."; return; }
      const updated = await busy($("[data-send]", box), "Sending", () => api.post(`/api/conversations/${id}/messages`, { body: reply.value }));
      reply.value = "";
      $("[data-ai-bar]", box).hidden = true;
      mount(msgs, thread(updated));
      animate(msgs.lastElementChild, { opacity: [0, 1], y: [12, 0], scale: [0.96, 1] }, { type: "spring", stiffness: 380, damping: 26 });
      msgs.scrollTop = msgs.scrollHeight;
      const item = convos.find((x) => x.id === id);
      item.last = updated.messages.at(-1);
      convos.sort((a, b) => (b.last?.at || "").localeCompare(a.last?.at || ""));
      drawList();
      toast(`Sent to ${updated.client_name.split(" ")[0]}`);
    });
  }

  if (activeId) await open(activeId);
  else mount($("[data-thread]", page), html`<div class="empty-thread">${icon("inbox")}<p>Pick a conversation to read it.</p></div>`);
}
