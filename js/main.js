// Built by Cole - byco.dev
// Plain JS, no libraries. Everything still works (minus the animations) if this fails to load.

document.documentElement.classList.add("js");
(() => {
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FORM_ENDPOINT = "https://api.web3forms.com/submit";
  const FORM_KEY = "f721d4f0-b55e-42cb-87f1-982c13390e7b"; // Web3Forms access key, safe to be public

  // Plans. All prices are in GBP - change them here and the cards update.
  // Yearly is the setup plus 10 months, so paying yearly gets 2 months free.
  const PLANS = [
    {
      name: "Starter",
      size: "One page",
      mo: 15,
      setup: 149,
      once: 299,
      renew: 150,
      days: 3,
      rev: 2,
      hrs: 1,
      who: "For trades, cleaners, barbers, tutors and anyone who just needs to be found.",
      items: [
        "One-page website",
        "Your services and prices",
        "Opening hours and Google Map",
        "Call, WhatsApp and email buttons",
      ],
    },
    {
      name: "Business",
      size: "Up to 5 pages",
      mo: 29,
      setup: 249,
      once: 539,
      renew: 290,
      days: 10,
      rev: 2,
      hrs: 2,
      hot: true,
      who: "For salons, cafés, gyms, coaches and growing local businesses.",
      items: [
        "Up to 5 pages",
        "Booking or quote button",
        "Gallery or reviews page",
        "Local SEO so nearby customers find you",
        "Your own domain set up",
      ],
    },
    {
      name: "Pro",
      size: "Up to 10 pages",
      mo: 49,
      setup: 399,
      once: 889,
      renew: 490,
      days: 18,
      rev: 3,
      hrs: 4,
      who: "For established businesses that want everything.",
      items: [
        "Everything in Business",
        "Up to 10 pages",
        "Booking request form that goes straight to your email",
        "Blog or news section",
        "Google Business profile help",
        "Monthly visitor stats",
      ],
    },
  ];
  const state = { pay: "monthly" };

  // Currency picker. Prices are set in pounds, other currencies are just a guide.
  // Rates are fetched once and cached for 12 hours, these are the fallback.
  const SYM = { GBP: "£", USD: "$", EUR: "€", CAD: "CA$", AUD: "A$", NZD: "NZ$" };
  const NAME = {
    GBP: "pounds",
    USD: "US dollars",
    EUR: "euros",
    CAD: "Canadian dollars",
    AUD: "Australian dollars",
    NZD: "New Zealand dollars",
  };
  let RATES = { GBP: 1, USD: 1.33, EUR: 1.15, CAD: 1.86, AUD: 2.05, NZD: 2.33 };
  const store = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch (_) {
        return null;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
      } catch (_) {}
    },
  };
  // Always start in pounds. Lots of UK computers are set to US English, so guessing
  // from the browser language showed dollars to people in Porthcawl. Visitors can
  // still pick another currency and it'll be remembered.
  function guessCur() {
    const saved = store.get("nsh-cur");
    return saved && SYM[saved] ? saved : "GBP";
  }
  state.cur = guessCur();
  const conv = (n) => {
    if (state.cur === "GBP") return n;
    const v = n * RATES[state.cur];
    return v < 100 ? Math.round(v) : Math.round(v / 5) * 5;
  };
  const gbp = (n) => SYM[state.cur] + conv(n).toLocaleString("en-GB");
  function paintMoney() {
    document.querySelectorAll("[data-gbp]").forEach((el) => {
      const n = +el.dataset.gbp;
      el.textContent = (el.dataset.pre || "") + gbp(n) + (el.dataset.suf || "");
    });
    document.querySelectorAll("[data-cur-sym]").forEach((el) => (el.textContent = SYM[state.cur]));
    document.querySelectorAll("[data-gbp-count]").forEach((el) => {
      el.dataset.to = conv(+el.dataset.gbpCount);
      if (el.dataset.counted) el.textContent = el.dataset.to;
    });
    const note = document.getElementById("cur-note");
    if (note) {
      note.hidden = state.cur === "GBP";
      note.textContent = `Showing prices in ${NAME[state.cur]} as a guide. My prices are set in pounds, so the exact amount can move a little with the exchange rate.`;
    }
    // forms send the currency the visitor was looking at, so I know what they saw
    document.querySelectorAll("[data-cur-field]").forEach((f) => (f.value = state.cur));
  }
  const LABEL = {
    GBP: "British pound",
    USD: "US dollar",
    EUR: "Euro",
    CAD: "Canadian dollar",
    AUD: "Australian dollar",
    NZD: "New Zealand dollar",
  };
  const curWrap = document.getElementById("cur"),
    curBtn = document.getElementById("cur-btn"),
    curMenu = document.getElementById("cur-menu");
  curMenu.innerHTML =
    Object.keys(SYM)
      .map(
        (k) =>
          `<li role="option" id="cur-${k}" data-cur="${k}" aria-selected="false"><b>${SYM[k]}</b><span>${LABEL[k]}</span><small>${k}</small></li>`,
      )
      .join("") +
    '<li class="cur-foot" role="presentation">Prices are set in pounds. Others are a guide.</li>';
  const curOpts = [...curMenu.querySelectorAll("[data-cur]")];
  let curFocus = 0;
  function syncCur() {
    document.getElementById("cur-sym").textContent = SYM[state.cur];
    document.getElementById("cur-code").textContent = state.cur;
    curBtn.setAttribute("aria-label", `Prices shown in ${NAME[state.cur]}. Change currency`);
    curOpts.forEach((o) => o.setAttribute("aria-selected", String(o.dataset.cur === state.cur)));
  }
  function focusOpt(i) {
    curFocus = (i + curOpts.length) % curOpts.length;
    curOpts.forEach((o, j) => o.classList.toggle("focus", j === curFocus));
    curMenu.setAttribute("aria-activedescendant", curOpts[curFocus].id);
  }
  function openCur(o) {
    curWrap.classList.toggle("open", o);
    curBtn.setAttribute("aria-expanded", String(o));
    if (o) {
      focusOpt(curOpts.findIndex((x) => x.dataset.cur === state.cur));
      curMenu.focus({ preventScroll: true });
    }
  }
  function pickCur(k) {
    state.cur = k;
    store.set("nsh-cur", k);
    syncCur();
    render();
    paintMoney();
    openCur(false);
    curBtn.focus();
  }
  curBtn.addEventListener("click", () => openCur(!curWrap.classList.contains("open")));
  curMenu.addEventListener("click", (e) => {
    const li = e.target.closest("[data-cur]");
    if (li) pickCur(li.dataset.cur);
  });
  curMenu.addEventListener("mousemove", (e) => {
    const li = e.target.closest("[data-cur]");
    if (li) focusOpt(curOpts.indexOf(li));
  });
  curMenu.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      focusOpt(curFocus + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      focusOpt(curFocus - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pickCur(curOpts[curFocus].dataset.cur);
    } else if (e.key === "Escape" || e.key === "Tab") {
      openCur(false);
      if (e.key === "Escape") curBtn.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if (!curWrap.contains(e.target)) openCur(false);
  });
  syncCur();
  (async () => {
    try {
      const c = JSON.parse(store.get("nsh-rates") || "null");
      if (c && Date.now() - c.t < 432e5) {
        Object.assign(RATES, c.r);
      } else {
        const r = await fetch("https://open.er-api.com/v6/latest/GBP");
        if (!r.ok) throw 0;
        const j = await r.json();
        const pick = {};
        Object.keys(SYM).forEach((k) => {
          if (j.rates && typeof j.rates[k] === "number") pick[k] = j.rates[k];
        });
        Object.assign(RATES, pick);
        store.set("nsh-rates", JSON.stringify({ t: Date.now(), r: pick }));
      }
      if (state.cur !== "GBP") {
        render();
        paintMoney();
      }
    } catch (_) {}
  })();

  // Plan cards (prices page) and the short summary list (homepage)
  function card(p, i) {
    let price, note;
    let save = "";

    if (state.pay === "monthly") {
      price = `<p class="big"><span class="num">${gbp(p.mo)}</span><span class="per">/month</span></p>`;
      note = `+ ${gbp(p.setup)} setup · 12-month minimum`;
    } else {
      price = `<p class="big"><span class="num">${gbp(p.once)}</span><span class="per">/year</span></p>`;
      note = `build + 1 year of upkeep · then ${gbp(p.renew)}/yr`;
      const saving = p.setup + 12 * p.mo - p.once;
      if (saving > 0) save = `<span class="save">2 months free · save ${gbp(saving)}</span>`;
    }

    const link = `/contact.html?need=${encodeURIComponent(p.name)}&pay=${state.pay}`;

    return `<li class="plan${p.hot ? " hot" : ""}" data-i="${i}" aria-label="${p.name} plan">
      ${p.hot ? '<span class="badge">My pick</span>' : ""}
      <div class="plan-top">
        <div><h3>${p.name}</h3><span class="muted small">${p.size}</span></div>
      </div>
      <p class="who">${p.who}</p>
      <div class="price">${price}<p class="note">${note}</p>${save}</div>
      <ul class="ticks">${p.items.map((t) => `<li>${t}</li>`).join("")}</ul>
      <div class="facts">
        <div><span>Ready in</span><b>~${p.days} days</b></div>
        <div><span>Revisions</span><b>${p.rev}</b></div>
        <div><span>Updates</span><b>${p.hrs} hr${p.hrs > 1 ? "s" : ""}/mo</b></div>
      </div>
      <div class="acts"><a class="btn ${p.hot ? "btn-p" : "btn-q"}" href="${link}">Choose ${p.name}</a></div>
    </li>`;
  }

  function summary(p) {
    return `<li class="ps${p.hot ? " hot" : ""}">
      <div class="ps-name"><b>${p.name}</b><span class="muted small">${p.size}</span></div>
      <p class="ps-who muted">${p.who}</p>
      <p class="ps-price"><b>${gbp(p.mo)}</b><span class="muted">/month</span><small class="muted">+ ${gbp(p.setup)} setup</small></p>
      <a class="btn ${p.hot ? "btn-p" : "btn-q"}" href="/contact.html?need=${encodeURIComponent(p.name)}">Get a quote</a>
    </li>`;
  }

  const plansEl = document.getElementById("plans");
  const summaryEl = document.getElementById("plan-sum");
  const jump = document.querySelector(".jump");
  let jumpWatcher;

  function render() {
    if (summaryEl) summaryEl.innerHTML = PLANS.map(summary).join("");
    if (!plansEl) return;
    const scroll = plansEl.scrollLeft;
    plansEl.innerHTML = PLANS.map(card).join("");
    plansEl.scrollLeft = scroll;
    watchJump();
  }

  // on phones the plan cards scroll sideways, these buttons jump between them
  function watchJump() {
    if (!jump) return;
    if (jumpWatcher) jumpWatcher.disconnect();
    jumpWatcher = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          jump.querySelectorAll("button").forEach((b) => {
            b.setAttribute("aria-current", String(b.dataset.jump === en.target.dataset.i));
          });
        });
      },
      { root: plansEl, threshold: 0.6 },
    );
    [...plansEl.children].forEach((c) => jumpWatcher.observe(c));
  }

  if (jump) {
    jump.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const target = plansEl.children[+b.dataset.jump];
      const pad = parseFloat(getComputedStyle(plansEl).paddingLeft);
      plansEl.scrollTo({
        left: target.offsetLeft - plansEl.offsetLeft - pad,
        behavior: RM ? "auto" : "smooth",
      });
    });
  }

  // monthly / yearly toggle
  const seg = document.querySelector(".seg.pay");
  function moveThumb() {
    if (!seg) return;
    const on = seg.querySelector('[aria-pressed="true"]');
    const thumb = seg.querySelector(".thumb");
    thumb.style.width = on.offsetWidth + "px";
    thumb.style.transform = `translateX(${on.offsetLeft}px)`;
  }
  if (seg) {
    seg.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      state.pay = b.dataset.pay;
      moveThumb();
      render();
    });
    addEventListener("resize", moveThumb);
    if (document.fonts) document.fonts.ready.then(moveThumb);
  }

  // Quote forms. The homepage has a short one, the contact page has the full one.
  // Both go through Web3Forms and land in my inbox.
  const checks = {
    name: (v) => (v.trim() ? "" : "Add your name so I know who to reply to."),
    email: (v) =>
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())
        ? ""
        : "That email looks off. Check it for a missing @ or dot.",
    contact: (v) => {
      const t = v.trim();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t)) return "";
      if (t.replace(/[^\d]/g, "").length >= 10) return "";
      return "Add an email or a phone number so I can get back to you.";
    },
    message: (v) =>
      v.trim().length >= 10 ? "" : "Tell me a little about your business (a sentence is fine).",
  };

  function ruleFor(field) {
    return checks[field.dataset.rule || field.name];
  }

  function checkField(field) {
    const rule = ruleFor(field);
    if (!rule) return true;
    const msg = rule(field.value);
    const err = document.getElementById(field.getAttribute("aria-describedby"));
    if (err) err.textContent = msg;
    field.setAttribute("aria-invalid", msg ? "true" : "false");
    return !msg;
  }

  document.querySelectorAll(".quote-form").forEach((form) => {
    const fields = [...form.querySelectorAll("[required]")];

    fields.forEach((f) => {
      f.addEventListener("blur", () => f.value && checkField(f));
      f.addEventListener("input", () => f.getAttribute("aria-invalid") === "true" && checkField(f));
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const bad = fields.filter((f) => !checkField(f));
      if (bad.length) {
        if (!RM) {
          bad.forEach((f) => {
            f.classList.remove("shake");
            void f.offsetWidth; // restart the animation
            f.classList.add("shake");
          });
        }
        bad[0].focus();
        return;
      }
      if (form._honey.value) return; // a bot filled the hidden field

      const btn = form.querySelector("[type=submit]");
      const label = btn.firstChild.textContent;
      btn.disabled = true;
      btn.firstChild.textContent = "Sending… ";

      try {
        const res = await fetch(FORM_ENDPOINT, {
          method: "POST",
          body: web3Data(new FormData(form)),
          headers: { Accept: "application/json" },
        });
        const data = await res.json().catch(() => ({}));
        // only count it as sent if Web3Forms says success
        if (!res.ok || String(data.success) !== "true") throw new Error(res.status);
        form.classList.add("sent");
        const done = form.querySelector(".done");
        done.hidden = false;
        done.focus();
      } catch (_) {
        btn.disabled = false;
        btn.firstChild.textContent = label;
        alertBox(form, "That didn't send. Tap below to send it to me on WhatsApp instead.");
        waFallback(form);
      }
    });
  });

  // Web3Forms wants the key and a "subject" field, and doesn't need the honeypot
  function web3Data(fd) {
    fd.set("access_key", FORM_KEY);
    fd.set("subject", fd.get("_subject") || "Quote request");
    fd.set("from_name", "byco.dev");
    fd.delete("_subject");
    fd.delete("_honey");
    return fd;
  }

  // If the form can't send, hand the visitor a WhatsApp link with everything they typed
  function waFallback(form) {
    const skip = ["_honey", "_subject", "currency", "payment"];
    const lines = ["Hi Cole, I filled in the quote form on your site:"];
    for (const [k, v] of new FormData(form)) {
      if (skip.includes(k) || !String(v).trim()) continue;
      lines.push(k.charAt(0).toUpperCase() + k.slice(1) + ": " + String(v).trim());
    }
    let a = form.querySelector(".wa-fallback");
    if (!a) {
      a = document.createElement("a");
      a.className = "btn btn-wa wa-fallback";
      a.target = "_blank";
      a.rel = "noopener";
      a.style.marginTop = "12px";
      a.textContent = "Send it on WhatsApp";
      form.querySelector(".form-error").insertAdjacentElement("afterend", a);
    }
    a.href = "https://wa.me/447865606629?text=" + encodeURIComponent(lines.join("\n"));
  }

  function alertBox(form, text) {
    let box = form.querySelector(".form-error");
    if (!box) {
      box = document.createElement("p");
      box.className = "err form-error";
      box.setAttribute("role", "alert");
      form.querySelector("[type=submit]").insertAdjacentElement("afterend", box);
    }
    box.textContent = text;
  }

  // Links like /contact.html?need=Business&pay=yearly fill the form in for you
  const params = new URLSearchParams(location.search);
  const pack = document.getElementById("pack");
  if (pack && params.get("need")) {
    const want = params.get("need");
    const match = [...pack.options].find((o) => o.text === want);
    if (match) {
      pack.value = match.text;
      pack.closest(".f").classList.add("filled");
    }
    const pay = document.querySelector('.quote-form [name="payment"]');
    if (pay && params.get("pay")) pay.value = params.get("pay") === "once" ? "Pay yearly" : "Monthly";
  }
  if (pack) pack.addEventListener("change", () => pack.closest(".f").classList.remove("filled"));

  // Header: background once you scroll, and the menu on smaller screens
  const bar = document.getElementById("top-bar");
  const nav = document.querySelector(".nav");
  const menuBtn = document.getElementById("menu-btn");

  addEventListener("scroll", () => bar.classList.toggle("scrolled", scrollY > 10), { passive: true });
  bar.classList.toggle("scrolled", scrollY > 10);

  function setMenu(open) {
    nav.classList.toggle("open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  menuBtn.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("open")) {
      setMenu(false);
      menuBtn.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if (nav.classList.contains("open") && !nav.contains(e.target)) setMenu(false);
  });

  // Phone bar at the bottom: hidden while a quote form or the footer is on screen
  const mbar = document.getElementById("mbar");
  const inView = new Set();
  const mbarWatch = new IntersectionObserver(
    (entries) => {
      entries.forEach((en) => (en.isIntersecting ? inView.add(en.target) : inView.delete(en.target)));
      mbar.classList.toggle("hide", inView.size > 0);
    },
    { threshold: 0.15 },
  );
  document.querySelectorAll(".quote-form, #footer").forEach((el) => mbarWatch.observe(el));

  // How it works: the line fills in and the numbers light up as you scroll past
  const steps = document.getElementById("steps");
  if (steps) {
    const items = [...steps.children];
    const update = () => {
      const r = steps.getBoundingClientRect();
      const p = Math.min(Math.max((innerHeight * 0.75 - r.top) / r.height, 0), 1);
      steps.style.setProperty("--prog", p);
      items.forEach((s, i) => s.classList.toggle("lit", p >= i / items.length + 0.02));
    };
    addEventListener("scroll", update, { passive: true });
    update();
  }

  // Fade sections in as you scroll
  const reveals = document.querySelectorAll(".reveal");
  if (RM || !("IntersectionObserver" in window)) {
    reveals.forEach((el) => el.classList.add("in"));
  } else {
    const ro = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          const el = en.target;
          const siblings = [...el.parentElement.children].filter((c) => c.classList.contains("reveal"));
          el.style.transitionDelay = Math.min(siblings.indexOf(el), 5) * 80 + "ms";
          el.classList.add("in");
          ro.unobserve(el);
        });
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    reveals.forEach((el) => ro.observe(el));
  }

  // Before/after slider - gives it a little wiggle the first time it's seen
  const ba = document.getElementById("ba");
  if (ba) {
    const range = document.getElementById("ba-range");
    const setX = (v) => ba.style.setProperty("--x", v + "%");
    range.addEventListener("input", () => setX(range.value));
    if (!RM) {
      const watch = new IntersectionObserver(
        (entries) => {
          if (!entries[0].isIntersecting) return;
          watch.disconnect();
          let start = null;
          const wiggle = (ts) => {
            start ??= ts;
            const p = Math.min((ts - start) / 1600, 1);
            const v = 50 + Math.sin(p * Math.PI * 2) * 22 * (1 - p);
            setX(v);
            range.value = v;
            if (p < 1 && !ba.matches(":active")) requestAnimationFrame(wiggle);
          };
          setTimeout(() => requestAnimationFrame(wiggle), 500);
        },
        { threshold: 0.6 },
      );
      watch.observe(ba);
    }
  }

  // The fake search box in the "Ready for Google" card types out a few searches
  const typed = document.getElementById("typed");
  if (typed && !RM) {
    const words = ["barber near me", "cafe porthcawl", "plumber bridgend", "dog groomer near me"];
    let w = 0;
    let c = words[0].length;
    let deleting = true;
    setInterval(() => {
      if (deleting) {
        c--;
        if (c <= 0) {
          deleting = false;
          w = (w + 1) % words.length;
        }
      } else {
        c++;
        if (c >= words[w].length) {
          deleting = true;
          c = words[w].length + 8; // pause on the full word for a bit
        }
      }
      typed.textContent = words[w].slice(0, Math.max(0, Math.min(c, words[w].length)));
    }, 110);
  }

  render();
  moveThumb();
  paintMoney();
})();
