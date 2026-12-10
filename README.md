# Built by Cole

The website for **Built by Cole**: websites and 60-second videos for small businesses in Porthcawl and South Wales.

**Live site:** [byco.dev](https://byco.dev) · **Contact:** [hello@byco.dev](mailto:hello@byco.dev)

---

## About

A fast, static site written in plain HTML, CSS and JavaScript, with no frameworks and no build step. It has a dark, Apple-inspired design (true black, graphite panels, system fonts, one purple accent), works on any screen size, and is set up for local search (page titles, descriptions, sitemap and business info for Google).

## Pages

| Page | What it's for |
| --- | --- |
| [`index.html`](index.html) | Homepage: what I do, recent work, plans and the quote form |
| [`work.html`](work.html) | Client and personal projects |
| [`prices.html`](prices.html) | Website plans: one-off setup plus a monthly fee |
| [`videos.html`](videos.html) | Short-form videos for Shorts, TikTok and Reels |
| [`thumbnails.html`](thumbnails.html) | Thumbnail design for YouTube, TikTok and Instagram, kept separate from the main site |
| [`about.html`](about.html) | About me |
| [`contact.html`](contact.html) | Free quote form |
| [`privacy.html`](privacy.html), [`terms.html`](terms.html), [`404.html`](404.html) | Legal pages and the not-found page |

## Folder layout

```
css/style.css     shared styles
js/main.js        shared scripts (plans, currency, forms, animations)
img/              screenshots of client work
thumbnails/       thumbnail images shown on thumbnails.html
CNAME             custom domain (byco.dev)
sitemap.xml       pages listed for search engines
robots.txt        crawler rules
```

## Running it locally

No install needed. Open `index.html` in a browser, or run a small local server so links work the same as on the live site:

```bash
python -m http.server 8000
```

Then go to http://localhost:8000.

## Adding a thumbnail

1. Put the image in `thumbnails/` (.jpg or .webp, about 1280px wide, under 300KB).
2. In `thumbnails.html`, add it to the `THUMBS` list near the top of the script:
   ```js
   {src:'/thumbnails/my-thumb.jpg', alt:'What the thumbnail shows', platform:'youtube'},
   ```
   `platform` is `youtube`, `tiktok` or `instagram`.

Thumbnail prices are in the `PACKS` list in the same script, in US dollars; the £ price is worked out automatically.

## Find me

- YouTube: [@builtbycolewales](https://www.youtube.com/@builtbycolewales)
- TikTok: [@builtbycolewales](https://www.tiktok.com/@builtbycolewales)
- Instagram: [@builtbycolewales](https://www.instagram.com/builtbycolewales)

---

© Built by Cole. All rights reserved. The code and content are here so you can see how the site is built, not for reuse.
