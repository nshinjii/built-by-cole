// Content Studio: AI captions with a live preview for each platform, plus the post library.
import { api } from "./api.js";
import { $, $$, html, mount, icon, niceDate, toast, busy, copy, animate, isoDate, addDays, confirmBox } from "./ui.js";

const PLATFORMS = [["instagram", "Instagram"], ["tiktok", "TikTok"], ["facebook", "Facebook"], ["google", "Google Business"]];
const platformName = Object.fromEntries(PLATFORMS);

function preview(platform, caption, tags, biz) {
  const handle = biz.name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const text = html`${caption} <span class="tags-inline">${tags.join(" ")}</span>`;
  if (platform === "instagram") return html`<div class="pv pv-ig"><header><span class="pv-av"></span><strong>${handle}</strong></header><div class="pv-img"></div><div class="pv-icons">♡ 💬 ↗</div><p><strong>${handle}</strong> ${text}</p></div>`;
  if (platform === "tiktok") return html`<div class="pv pv-tt"><div class="pv-video"><div class="pv-tt-copy"><strong>@${handle}</strong><p>${text}</p><span>♫ original sound</span></div><div class="pv-tt-rail"><i>♥<small>2.1k</small></i><i>💬<small>86</small></i><i>↗<small>Share</small></i></div></div></div>`;
  if (platform === "facebook") return html`<div class="pv pv-fb"><header><span class="pv-av"></span><span><strong>${biz.name}</strong><small>Just now</small></span></header><p>${text}</p><div class="pv-img wide"></div><footer><span>Like</span><span>Comment</span><span>Share</span></footer></div>`;
  return html`<div class="pv pv-g"><header><span class="pv-av"></span><span><strong>${biz.name}</strong><small>Update on Google</small></span></header><div class="pv-img wide"></div><p>${text}</p><span class="pv-g-btn">Book online</span></div>`;
}

export async function render(page, { refresh }) {
  const [posts, prof] = await Promise.all([api.get("/api/posts"), api.get("/api/profile")]);
  let platform = "instagram", variant = 0, result = null, filter = "all";
  const topics = [...prof.services.slice(0, 4).map((s) => s.name.toLowerCase()), "a Saturday in the shop", "meet the team"];

  mount(page, html`
    <div class="studio">
      <section class="panel glass enter">
        <div class="segmented wide" role="tablist" aria-label="Platform">${PLATFORMS.map(([id, label]) => html`<button type="button" role="tab" aria-selected="${id === platform}" data-p="${id}">${label}</button>`)}</div>
        <form data-form class="form">
          <label class="field"><span>What's the post about?</span><input data-topic maxlength="120" placeholder="e.g. skin fades, our new hot towel shave" autocomplete="off"></label>
          <div class="chips">${topics.map((t) => html`<button type="button" class="chip-btn" data-t="${t}">${t}</button>`)}</div>
          <button class="btn btn-ai btn-block" type="submit">${icon("sparkle")}Write the post</button>
          <p class="form-error" role="alert" hidden></p>
        </form>
        <div class="gen" data-gen hidden>
          <div class="progress" data-progress hidden><span></span><p>Reading your brand voice, writing the caption, picking hashtags</p></div>
          <div data-result hidden>
            <label class="field"><span>Caption</span><textarea rows="4" data-caption></textarea></label>
            <div class="field"><span>Hashtags</span><div class="hashtags" data-tags></div></div>
            <div class="ideas"><p class="muted small">Ideas for what to film or shoot</p><ul data-ideas></ul></div>
            <div class="draft-actions">
              <button class="link" type="button" data-again>${icon("refresh")}Try another version</button>
              <span class="spacer"></span>
              <button class="btn" type="button" data-copy>${icon("copy")}Copy</button>
              <button class="btn" type="button" data-save="draft">Save draft</button>
              <button class="btn btn-primary" type="button" data-save="scheduled">Schedule for tomorrow</button>
            </div>
          </div>
        </div>
      </section>
      <section class="preview-col enter" aria-label="Live preview"><p class="muted small">Live preview</p><div data-preview class="preview-frame">${preview(platform, "Your caption shows up here as you write.", [], prof.business)}</div></section>
    </div>

    <section class="panel glass enter">
      <header class="panel-head"><h3>Content library</h3>
        <div class="segmented small" data-filter>${[["all", "All"], ["draft", "Drafts"], ["scheduled", "Scheduled"], ["published", "Published"]].map(([id, l]) => html`<button type="button" aria-pressed="${id === filter}" data-f="${id}">${l}</button>`)}</div></header>
      <ul class="library" data-library></ul>
    </section>`);

  const drawLibrary = () => {
    const list = posts.filter((p) => filter === "all" || p.status === filter);
    mount($("[data-library]", page), list.length ? list.map((p) => html`<li>
      <span class="lib-platform">${platformName[p.platform]}</span>
      <p>${p.caption}<small>${p.hashtags.join(" ")}</small></p>
      <span class="status s-${p.status === "published" ? "done" : "booked"}">${p.status[0].toUpperCase() + p.status.slice(1)} ${niceDate(p.date)}</span>
      <button class="icon-btn" type="button" data-copy-id="${p.id}" aria-label="Copy caption">${icon("copy")}</button>
      <button class="icon-btn" type="button" data-del="${p.id}" aria-label="Delete post">${icon("trash")}</button></li>`)
      : html`<li class="empty">Nothing here yet. Write a post above and save it.</li>`);
  };
  drawLibrary();

  const tagsBox = $("[data-tags]", page), caption = $("[data-caption]", page), topic = $("[data-topic]", page);
  const drawPreview = () => {
    const tags = result ? result.hashtags : [];
    mount($("[data-preview]", page), preview(platform, caption.value || "Your caption shows up here as you write.", tags, prof.business));
  };
  const drawTags = () => mount(tagsBox, result.hashtags.map((t, i) => html`<button type="button" class="hashtag" data-rm="${i}" aria-label="Remove ${t}">${t}<span aria-hidden="true">${icon("x")}</span></button>`));

  const generate = async () => {
    const err = $(".form-error", page);
    err.hidden = true;
    if (!topic.value.trim()) { err.hidden = false; err.textContent = "Tell VALCANTO what the post is about first."; topic.focus(); return; }
    $("[data-gen]", page).hidden = false;
    $("[data-progress]", page).hidden = false;
    $("[data-result]", page).hidden = true;
    try {
      const [res] = await Promise.all([api.post("/api/ai/content", { platform, topic: topic.value, variant }), new Promise((r) => setTimeout(r, 900))]);
      result = res;
      caption.value = res.caption;
      drawTags();
      mount($("[data-ideas]", page), res.ideas.map((i) => html`<li>${i}</li>`));
      $("[data-progress]", page).hidden = true;
      $("[data-result]", page).hidden = false;
      animate($("[data-result]", page), { opacity: [0, 1], y: [10, 0] });
      drawPreview();
      animate($("[data-preview]", page).firstElementChild, { opacity: [0.4, 1], scale: [0.97, 1] }, { type: "spring", stiffness: 300, damping: 24 });
      refresh();
    } catch (ex) {
      $("[data-gen]", page).hidden = true;
      err.hidden = false;
      mount(err, ex.status === 403 ? html`${ex.message} <a href="#plans">See plans</a>` : ex.message);
    }
  };

  caption.addEventListener("input", drawPreview);
  $("[data-form]", page).addEventListener("submit", (e) => { e.preventDefault(); variant = 0; generate(); });
  page.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.p) {
      platform = b.dataset.p;
      $$("[data-p]", page).forEach((x) => x.setAttribute("aria-selected", x === b));
      if (result) generate(); else drawPreview();
    }
    if (b.dataset.t) { topic.value = b.dataset.t; variant = 0; generate(); }
    if (b.matches("[data-again]")) { variant += 1; generate(); }
    if (b.dataset.rm) { result.hashtags.splice(+b.dataset.rm, 1); drawTags(); drawPreview(); }
    if (b.matches("[data-copy]")) copy(`${caption.value}\n\n${result.hashtags.join(" ")}`, "Caption copied");
    if (b.dataset.save) {
      const scheduled = b.dataset.save === "scheduled";
      const p = await busy(b, "Saving", () => api.post("/api/posts", { platform, caption: caption.value, hashtags: result.hashtags, status: b.dataset.save, date: scheduled ? isoDate(addDays(new Date(), 1)) : undefined }));
      posts.unshift(p);
      drawLibrary();
      toast(scheduled ? "Scheduled for tomorrow" : "Saved to your library");
    }
    if (b.dataset.f) { filter = b.dataset.f; $$("[data-f]", page).forEach((x) => x.setAttribute("aria-pressed", x === b)); drawLibrary(); }
    if (b.dataset.copyId) { const p = posts.find((x) => x.id === +b.dataset.copyId); copy(`${p.caption}\n\n${p.hashtags.join(" ")}`, "Caption copied"); }
    if (b.dataset.del) {
      if (!(await confirmBox("Delete this post?", "It's removed from your library.", "Delete", true))) return;
      await api.del(`/api/posts/${b.dataset.del}`);
      posts.splice(posts.findIndex((x) => x.id === +b.dataset.del), 1);
      drawLibrary();
      toast("Post deleted");
    }
  });
}
