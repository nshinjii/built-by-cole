"""Turns a running copy of the WordPress site into the plain web pages served by GitHub Pages.

Used once, on 2026-12-24, to move the design to `main`. The pages on `main` are edited directly from then on.

    python3 wordpress/export-static.py http://localhost:8080 /path/to/output
"""
import hashlib, html, json, re, shutil, sys, urllib.error, urllib.request
from pathlib import Path

SRC, OUT = sys.argv[1].rstrip("/"), Path(sys.argv[2])
LIVE = "https://byco.dev"
HERE = Path(__file__).parent
THEME, PLUGIN = HERE / "themes/byco/assets", HERE / "plugins/byco-core/assets"
PAGES = """/ /work/ /work/nshinji-media/ /work/sg0hann/ /websites/ /prices/ /videos/ /about/ /contact/ /thanks/
/thumbnails/ /porthcawl/ /bridgend/ /website-cost/ /terms/ /privacy/ /nope/""".split()
# Old pages on byco.dev, which Google and people's links still point to.
OLD = "work prices videos about contact thumbnails porthcawl bridgend website-cost privacy terms".split()
KEY = "f721d4f0-b55e-42cb-87f1-982c13390e7b"  # Web3Forms access key. Made to be public.
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
       "connect-src 'self' https://api.web3forms.com; form-action https://api.web3forms.com; base-uri 'none'; object-src 'none'")


def get(path):
    try:
        with urllib.request.urlopen(SRC + path) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        if path == "/nope/":
            return e.read()
        raise


def write(path, data):
    file = OUT / path
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(data if isinstance(data, bytes) else data.encode())


def version(path):
    return hashlib.sha256((OUT / path).read_bytes()).hexdigest()[:8]


def one(pattern, text, new, count=1):
    out, n = re.subn(pattern, lambda m: new, text, flags=re.S)
    assert n == count or count is None, (pattern, n)
    return out


raw = {p: get(p).decode() for p in PAGES}

# WordPress prints its layout styles into every page. Gather them into one file, in the order WordPress uses.
order, sheets = [], {}
for page in raw.values():
    ids = []
    for sid, css in re.findall(r'<style (?:id|class)="([^"]+)">(.*?)</style>', page, re.S):
        css = re.sub(r"/\*#.*?\*/", "", css, flags=re.S).strip()
        ids.append(sid)
        if css not in sheets.setdefault(sid, []):
            sheets[sid].append(css)
    at = 0
    for sid in ids:
        if sid in order:
            at = order.index(sid) + 1
        else:
            order.insert(at, sid)
            at += 1
base = []
for sid in order:
    if sid == "core-block-supports-inline-css":  # differs per page, so join rule by rule
        rules = dict.fromkeys(r for css in sheets[sid] for r in re.findall(r"[^{}]+\{[^{}]*\}", css))
        base.append("".join(rules))
    elif sid == "wp-fonts-local":
        continue
    else:
        base.append(max(sheets[sid], key=len))
        assert all(len(set(sheets[sid])) == 1 or c in base[-1] for c in sheets[sid]), sid
write("css/base.css", "/* Layout basics carried over from the WordPress build. The design itself is in site.css. */\n" + "\n".join(base) + "\n")
fonts = sheets["wp-fonts-local"]
assert len(fonts) == 1
site = (THEME / "css/site.css").read_text()
faces = re.sub(r"url\(['\"]?[^'\")]*/fonts/([^'\")]+)['\"]?\)", r"url(/fonts/\1)", fonts[0])
write("css/site.css", faces + "\n\n" + re.sub(r"url\((['\"]?)\.\./fonts/", r"url(\1/fonts/", site))
shutil.copy(PLUGIN / "chat.css", OUT / "css/chat.css")
shutil.copytree(THEME / "fonts", OUT / "fonts", dirs_exist_ok=True)
for icon in ("favicon.svg", "favicon-32.png", "apple-touch-icon.png"):
    shutil.copy(THEME / "img" / icon, OUT / icon)
shutil.copy(PLUGIN / "share.png", OUT / "og-image.png")

replies = json.loads(get("/wp-json/byco/v1/replies"))
for r in replies:
    r["l"] = [[label, url.replace(SRC, "")] for label, url in r["l"]]
    if r["q"] == "What happens to my details?":
        r["a"] = "If you use the form, it's emailed to me through a service called Web3Forms, and I delete enquiries within 12 months. I never sell it. This chat doesn't save what you type."
write("chat/replies.json", json.dumps(replies, ensure_ascii=False, indent=1) + "\n")

HEAD = """<meta http-equiv="Content-Security-Policy" content="%s">
<meta name="referrer" content="strict-origin-when-cross-origin">""" % CSP
images = set()


def image(m):
    images.add(m[1])
    return "/img/" + m[1]


for path, page in raw.items():
    missing = path == "/nope/"
    head, body = page.split("</head>", 1)
    head = one(r'<html lang="en-US">', head, '<html lang="en-GB">')
    head = re.sub(r'<style .*?</style>\n?', "", head, flags=re.S)
    head = re.sub(r'<script id="wp-importmap".*?</script>\n?', "", head, flags=re.S)
    head = re.sub(r"<link rel=['\"](?:alternate|https://api\.w\.org/|EditURI|shortlink|modulepreload|stylesheet)['\"][^>]*>\n?", "", head)
    head = one(r'<meta charset="UTF-8" />', head, '<meta charset="utf-8">\n' + HEAD)
    head = head.replace("<title>", '<link rel="stylesheet" href="/css/base.css?v=%s">\n<link rel="stylesheet" href="/css/site.css?v=%s">\n<title>' % (version("css/base.css"), version("css/site.css")))
    head = re.sub(r"(?:%s)?/wp-content/themes/byco/assets/img/" % re.escape(SRC), "/", head)
    head = re.sub(r"(?:%s)?/wp-content/themes/byco/assets/fonts/" % re.escape(SRC), "/fonts/", head)
    head = head.replace(SRC + "/wp-content/plugins/byco-core/assets/share.png", LIVE + "/og-image.png")
    head = re.sub(re.escape(SRC) + r"/wp-content/uploads/\d+/\d+/([\w.-]+)", lambda m: LIVE + image(m), head)
    head = head.replace(SRC, LIVE)
    if missing:
        head = re.sub(r'<link rel="canonical"[^>]*>\n?', "", head)
        head = one(r"<meta name='robots' content='max-image-preview:large' />", head, '<meta name="robots" content="noindex">')

    body = body.split('<script type="speculationrules">')[0]
    body = re.sub(re.escape(SRC) + r"/wp-content/uploads/\d+/\d+/([\w.-]+)", image, body)
    body = body.replace(SRC, "")
    body = re.sub(r'\s+data-wp-[\w-]+=(?:"[^"]*"|\'[^\']*\')', "", body)
    body = re.sub(r"<body class=\"([^\"]*)\"", lambda m: '<body class="%s"' % " ".join(c for c in m[1].split() if not re.match(r"wp-singular|page-id|post(id)?-|page-template|wp-embed|wp-theme|single", c)), body)
    # The form. It works without JavaScript too: Web3Forms then sends people on to the thank-you page.
    if 'id="enquiry"' in body:
        body = one(r'action="/contact/#enquiry" novalidate', body, 'action="https://api.web3forms.com/submit"')
        body = one(r'<input type="hidden" name="byco_topic".*?<input type="hidden" name="byco_nonce"[^>]*>', body,
                   '<input type="hidden" name="access_key" value="%s">\n\t\t<input type="hidden" name="subject" value="New enquiry from byco.dev">\n'
                   '\t\t<input type="hidden" name="from_name" value="byco.dev">\n\t\t<input type="hidden" name="redirect" value="%s/thanks/">' % (KEY, LIVE))
        body = one(r'<input name="byco_website_confirm" tabindex="-1" autocomplete="off">', body, '<input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off">')
        for f in ("name", "contact", "need", "message"):
            body = body.replace('name="byco_%s"' % f, 'name="%s"' % f)
        assert "byco_" not in body
    if path == "/privacy/":
        body = one(r"The form emails your message to me and keeps.*?after you send a message\.", body,
                   'The form sends your message through <a href="https://web3forms.com/">Web3Forms</a>, a form service that passes it to my email inbox. '
                   "This site doesn&#8217;t keep a copy. The chat box answers inside your browser, so nothing you type there is sent to me or saved.")
        body = one(r"The company hosting the site keeps.*?may use its own cookie to do that\.", body,
                   "The site is hosted by GitHub Pages, which may keep standard logs, such as IP addresses, for security.")
        body = one(r"I don&#8217;t add any advertising cookies\..*?as described above\.", body, "This site doesn&#8217;t set any cookies or use any tracking.")
        body = one(r"Enquiries are deleted from this site within 12 months\.", body, "I delete enquiries that don&#8217;t turn into work within 12 months.")
    body = body.rstrip() + "\n" + "".join('<script defer src="/%s?v=%s"></script>\n' % (js, version(js)) for js in (["js/site.js", "js/form.js", "js/chat.js"] if 'id="enquiry"' in body else ["js/site.js", "js/chat.js"])) + "</body>\n</html>\n"
    out = re.sub(r"[ \t]+\n", "\n", head + "</head>" + body)
    out = re.sub(r"\n{2,}", "\n", out)
    assert "localhost" not in out and "wp-content" not in out and "wp-json" not in out, path
    write("404.html" if missing else path.strip("/") + "/index.html" if path != "/" else "index.html", out)

for name in images:
    m = re.search(r"/wp-content/uploads/\d+/\d+/" + re.escape(name), "".join(raw.values()))
    write("img/" + name, get(m[0]))

# GitHub Pages can't send real redirects, so each old address is a tiny page that moves people on.
for name in OLD:
    new = "/%s/" % name
    write(name + ".html", """<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<title>This page has moved | Byco</title>
<link rel="canonical" href="%s%s">
<script src="/js/moved.js"></script>
<meta http-equiv="refresh" content="0; url=%s">
</head>
<body><p>This page has moved to <a href="%s">byco.dev%s</a>.</p></body>
</html>
""" % (LIVE, new, new, new, new))

listed = [p for p in PAGES if p not in ("/thanks/", "/nope/")]
write("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + "".join("  <url><loc>%s%s</loc><lastmod>2026-12-24</lastmod></url>\n" % (LIVE, p) for p in listed) + "</urlset>\n")
write("robots.txt", "User-agent: *\nAllow: /\n\nSitemap: %s/sitemap.xml\n" % LIVE)
print(len(raw), "pages,", len(images), "images,", len(replies), "replies")
