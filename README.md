# Byco

The website for **Byco** (Built by Cole): websites and short videos for small businesses in Porthcawl and South Wales.

**Live site:** [byco.dev](https://byco.dev) · **Contact:** [projects@byco.dev](mailto:projects@byco.dev)

Plain HTML, CSS and JavaScript, served free by GitHub Pages from the `main` branch. There is no build step. Anything merged into `main` is live about a minute later.

## Where things are

| Path | What it is |
| --- | --- |
| `index.html` | Homepage |
| `work/`, `work/sg0hann/`, `work/nshinji-media/` | Work, and one page per project |
| `websites/`, `prices/`, `videos/`, `thumbnails/` | What I offer |
| `porthcawl/`, `bridgend/`, `website-cost/` | Pages for local searches and price questions |
| `about/`, `contact/`, `thanks/`, `privacy/`, `terms/`, `404.html` | Everything else. `thanks/` shows after an enquiry is sent |
| `work.html`, `prices.html` and the other `.html` files at the top | Old addresses. Each one only moves people to the new page. Keep them |
| `css/site.css` | The design |
| `css/base.css` | Layout basics carried over from the WordPress version. Rarely needs touching |
| `js/form.js` | The enquiry form, sent through [Web3Forms](https://web3forms.com) |
| `js/chat.js`, `chat/replies.json` | The chat box and its replies |
| `js/site.js` | Phone menu and small touches |
| `google*.html`, `CNAME` | Google verification and the web address. Leave these alone |

## Changing things

- **Words or prices:** edit the page's `index.html`. Prices also appear on the homepage, `prices/`, `website-cost/`, the local pages and in `chat/replies.json`, so search the whole project for the old number.
- **Header or footer:** they are repeated in every page, so change every page.
- **CSS or JavaScript:** after a change, change the `?v=` code after that file's name in every page, so browsers fetch the new copy.
- **A new page:** copy an existing folder, change the title, description, canonical address and share tags at the top, then add it to `sitemap.xml`.
- **Where enquiries go:** set in the Web3Forms account that owns the form's access key. The key in the page is made to be public.

## Running it on your computer

```bash
python -m http.server 8000
```

Then open http://localhost:8000.

---

© Byco. All rights reserved. The code and content are here so you can see how the site is built, not for reuse.
