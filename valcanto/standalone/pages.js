// Switches the single file between the landing page and the app, which are two
// separate pages on the Python and Rust servers.
(() => {
  const landing = document.getElementById("landing-page");
  const app = document.getElementById("app-page");
  const APP_ROUTE = /^#(signin|signup|dashboard|inbox|calendar|clients|campaigns|automations|studio|profile|plans|export)(\/|$)/;
  const remember = (mode) => { try { sessionStorage.setItem("valcanto-mode", mode); } catch {} };
  const remembered = () => { try { return sessionStorage.getItem("valcanto-mode"); } catch { return null; } };
  let started = false;

  window.VALCANTO_OPEN_APP = (hash) => {
    remember("app");
    if (hash && location.hash !== hash) history.replaceState(null, "", hash);
    document.getElementById("css-landing").media = "not all";
    document.getElementById("css-app").media = "all";
    landing.hidden = true;
    app.hidden = false;
    document.title = "VALCANTO";
    scrollTo(0, 0);
    if (!started) { started = true; window.VALCANTO_START_APP(); }
  };

  window.VALCANTO_HOME = () => {
    remember("landing");
    history.replaceState(null, "", location.pathname + location.search);
    location.reload();
  };

  window.VALCANTO_BOOT = () => {
    if (APP_ROUTE.test(location.hash) || (!location.hash && remembered() === "app")) window.VALCANTO_OPEN_APP();
  };

  function toast(text) {
    const host = document.getElementById("toasts");
    if (!host) return;
    const el = document.createElement("div");
    el.className = "toast glass toast-ok";
    el.setAttribute("role", "status");
    el.innerHTML = '<span class="toast-dot"></span><span></span>';
    el.lastChild.textContent = text;
    host.append(el);
    setTimeout(() => el.remove(), 3200);
  }

  async function exportCsv(name) {
    const csv = window.VALCANTO_CSV(name);
    if (csv === null) return;
    // Inside a preview frame downloads are blocked, so the CSV goes to the clipboard.
    if (window.top !== window) {
      try { await navigator.clipboard.writeText(csv); toast(`Copied the ${name} CSV. Paste it into a spreadsheet.`); }
      catch { toast("Your browser blocked the download. Open this file on its own to download it."); }
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `valcanto-${name}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    const href = a.getAttribute("href");
    if (href === "/") {
      e.preventDefault();
      if (app.hidden) scrollTo({ top: 0, behavior: "smooth" }); else window.VALCANTO_HOME();
    } else if (href.startsWith("/app")) {
      e.preventDefault();
      window.VALCANTO_OPEN_APP(href.slice(4) || "#signin");
    } else if (href.startsWith("/api/export/")) {
      e.preventDefault();
      exportCsv(href.includes("clients") ? "clients" : "bookings");
    }
  }, true);
})();
