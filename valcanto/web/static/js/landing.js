// VALCANTO landing page: theme toggle, demo sign-in and the hero conversation.
(() => {
  const root = document.documentElement;
  root.classList.add("js");

  document.querySelectorAll("[data-theme-toggle]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const next = root.dataset.theme === "light" ? "dark" : "light";
      root.dataset.theme = next;
      localStorage.setItem("valcanto-theme", next);
    })
  );

  document.querySelectorAll("[data-demo]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      btn.textContent = "Opening the demo shop";
      const res = await fetch("/api/auth/demo", { method: "POST" });
      if (res.ok) location.href = "/app";
      else { btn.disabled = false; btn.textContent = "Try the live demo"; }
    })
  );

  // The hero plays one short conversation, once, when the page loads.
  const steps = [...document.querySelectorAll(".chat [data-step]")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const show = (el) => { el.style.opacity = 1; el.style.transform = "none"; };

  const play = () => {
    const M = window.Motion;
    if (reduced || !M) {
      steps.forEach((el) => (el.dataset.step === "2" ? (el.style.display = "none") : show(el)));
      return;
    }
    const at = [0.5, 1.4, 2.9, 4.1, 4.9];
    steps.forEach((el, i) => {
      const from = el.classList.contains("out") ? 24 : el.classList.contains("confirm") ? 0 : -24;
      M.animate(el, { opacity: [0, 1], x: [from, 0], y: [10, 0], scale: [el.classList.contains("confirm") ? 0.85 : 0.96, 1] },
        { delay: at[i], type: "spring", stiffness: 260, damping: 24 });
    });
    const typing = steps.find((el) => el.dataset.step === "2");
    setTimeout(() => M.animate(typing, { opacity: 0, height: 0 }, { duration: 0.25 }), 2800);
    M.animate(".hero-copy > *", { opacity: [0, 1], y: [18, 0] }, { delay: M.stagger(0.08), duration: 0.7, ease: [0.22, 1, 0.36, 1] });
  };
  if (document.readyState === "complete") play();
  else addEventListener("load", play);
})();
