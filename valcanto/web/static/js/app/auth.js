// Sign in and sign up screens.
import { api } from "./api.js";
import { $, html, mount, animate, busy } from "./ui.js";

export function renderAuth(root, mode, onDone) {
  const signup = mode === "signup";
  mount(root, html`
    <div class="auth">
      <a class="wordmark auth-mark" href="/" aria-label="VALCANTO home"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 17 14 33 31 6" fill="none" stroke="currentColor" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M35.5-3c.6 3.6 1.7 4.7 5.3 5.3-3.6.6-4.7 1.7-5.3 5.3-.6-3.6-1.7-4.7-5.3-5.3 3.6-.6 4.7-1.7 5.3-5.3Z" fill="var(--pole-red)"/></svg>ALCANTO</a>
      <form class="auth-card glass" novalidate>
        <h1>${signup ? "Set up your shop" : "Welcome back"}</h1>
        <p class="muted">${signup ? "Free for up to 50 clients. We'll load a sample diary so you can try everything straight away." : "Sign in to your shop's workspace."}</p>
        ${signup ? html`
          <label class="field"><span>Your name</span><input name="name" autocomplete="name" required></label>
          <label class="field"><span>Business name</span><input name="business" autocomplete="organization" placeholder="e.g. Northside Barber Co."></label>` : ""}
        <label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
        <label class="field"><span>Password</span><input name="password" type="password" autocomplete="${signup ? "new-password" : "current-password"}" minlength="8" required>
          ${signup ? html`<small>At least 8 characters.</small>` : ""}</label>
        <p class="form-error" role="alert" hidden></p>
        <button class="btn btn-primary btn-block" type="submit">${signup ? "Create my workspace" : "Sign in"}</button>
        <button class="btn btn-block" type="button" data-demo>Explore the demo shop instead</button>
        <p class="auth-switch">${signup ? html`Already have an account? <a href="#signin">Sign in</a>` : html`New to VALCANTO? <a href="#signup">Create a free account</a>`}</p>
      </form>
    </div>`);

  const form = $("form", root);
  const err = $(".form-error", form);
  animate(form, { opacity: [0, 1], y: [16, 0], scale: [0.98, 1] }, { type: "spring", stiffness: 260, damping: 26 });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.hidden = true;
    const data = Object.fromEntries(new FormData(form));
    const btn = $("button[type=submit]", form);
    try {
      await busy(btn, signup ? "Setting up your shop" : "Signing in", () => api.post(signup ? "/api/auth/signup" : "/api/auth/signin", data));
      history.replaceState(null, "", "#dashboard");
      onDone();
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
      animate(form, { x: [0, -8, 8, -4, 4, 0] }, { duration: 0.4 });
    }
  });
  $("[data-demo]", form).addEventListener("click", async (e) => {
    await busy(e.currentTarget, "Opening the demo shop", () => api.post("/api/auth/demo"));
    history.replaceState(null, "", "#dashboard");
    onDone();
  });
}
