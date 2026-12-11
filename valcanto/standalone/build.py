"""Builds dist/valcanto.html: the landing page and the whole app in one file, with the
API running in the browser (mock-api.js). Open it straight from your computer, no server.

Usage, from valcanto/:  python3 standalone/build.py
Needs Node (npx fetches esbuild 0.25.12 the first time).
"""
import base64
import json
import re
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
WEB = ROOT / "web"
STATIC = WEB / "static"
OUT = ROOT / "dist" / "valcanto.html"


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def data_uri(path: Path, mime: str) -> str:
    return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode()


def body_of(html: str) -> str:
    inner = html.split("<body>", 1)[1].split("</body>", 1)[0]
    return re.sub(r"\s*<script[^>]*></script>", "", inner).strip()


def safe_script(js: str) -> str:
    # Nothing inside an inline script may close the tag early.
    return js.replace("</script", "<\\/script")


def bundle_app() -> str:
    out = subprocess.run(
        ["npx", "--yes", "esbuild@0.25.12", str(STATIC / "js/app/app.js"), "--bundle", "--format=iife",
         "--minify", "--target=es2022", "--legal-comments=none"],
        check=True, capture_output=True, text=True).stdout
    # The app leaves for "/" when you sign out; here that means the landing page.
    out = re.sub(r'location\.href\s*=\s*"/"', "VALCANTO_HOME()", out)
    assert 'location.href="/"' not in out
    return out


def main() -> None:
    tokens = read(STATIC / "css/tokens.css")
    tokens = tokens.replace('url("../fonts/bricolage.woff2")', f'url("{data_uri(STATIC / "fonts/bricolage.woff2", "font/woff2")}")')
    tokens = tokens.replace('url("../fonts/instrument-sans.woff2")', f'url("{data_uri(STATIC / "fonts/instrument-sans.woff2", "font/woff2")}")')
    assert "../fonts" not in tokens

    landing_js = read(STATIC / "js/landing.js").replace('location.href = "/app"', 'VALCANTO_OPEN_APP("#dashboard")')
    assert "VALCANTO_OPEN_APP" in landing_js

    landing_html = read(WEB / "index.html")
    title = re.search(r"<title>(.*?)</title>", landing_html).group(1)
    description = re.search(r'<meta name="description" content="([^"]*)"', landing_html).group(1)

    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="claude:search" content="VALCANTO, an AI front desk for barbershops and salons: a marketing landing page plus a working demo app. Try the demo shop to reply to messages with AI, drag bookings around a calendar, manage clients, write campaigns and social posts. Liquid glass look in light and dark.">
<meta name="description" content="{description}">
<link rel="icon" href="{data_uri(STATIC / "favicon.svg", "image/svg+xml")}" type="image/svg+xml">
<style>{tokens}</style>
<style id="css-landing">{read(STATIC / "css/landing.css")}</style>
<style id="css-app" media="not all">{read(STATIC / "css/app.css")}</style>
<script>try{{document.documentElement.dataset.theme=localStorage.getItem("valcanto-theme")||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark")}}catch{{document.documentElement.dataset.theme="dark"}}</script>
</head>
<body>
<div id="landing-page">
{body_of(landing_html)}
</div>
<div id="app-page" hidden>
{body_of(read(WEB / "app.html"))}
</div>
<script>{safe_script(read(STATIC / "vendor/motion.js"))}</script>
<script>window.VALCANTO_SEED={safe_script(read(ROOT / "shared/seed.json"))};window.VALCANTO_AI={safe_script(read(ROOT / "shared/ai.json"))};</script>
<script>{safe_script(read(HERE / "mock-api.js"))}</script>
<script>{safe_script(read(HERE / "pages.js"))}</script>
<script>window.VALCANTO_START_APP=()=>{{{safe_script(bundle_app())}}};VALCANTO_BOOT();</script>
<script>{safe_script(landing_js)}</script>
</body>
</html>
"""
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(page, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)} ({len(page.encode()) / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
