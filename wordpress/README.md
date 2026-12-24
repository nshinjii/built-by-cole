# Byco on WordPress

Two parts, installed separately:

- `themes/byco`: how the site looks. A block theme, so headers, footers and pages are editable in WordPress.
- `plugins/byco-core`: what the site does. Projects, enquiries, prices, search settings, old-link redirects.

Needs WordPress 6.6+ and PHP 8.0+. No other plugins are needed.

## Install

1. Run `./build.sh`. It writes `dist/byco.zip` and `dist/byco-core.zip`.
2. In WordPress, upload and activate the theme, then the plugin.
3. Activating the plugin adds the pages and projects once. A page already using one of the addresses is kept as a draft, never deleted.
4. Set the site title to `Byco`.

## Edit

- **Prices, contact details, launch offer:** Settings > Byco. Changes show everywhere.
- **Projects:** Projects > Add project. Set the main image (desktop), phone image, colour, link and whether it is a client site, your own or a concept. Order by the Order field.
- **Chat box:** switch it on or off in Settings > Byco. The starting replies are in `plugins/byco-core/chat/replies.txt`. Add your own under Chat replies; one with the same question replaces the original. Matching happens in the visitor's browser and nothing they type is sent or saved.
- **Enquiries:** emailed to the private address in Settings > Byco, and kept under Enquiries for 12 months.
- **Pages and search text:** edit the page as normal; the search title and description are at the bottom.

## Not in this repo

`plugins/byco-core/seed/private/` holds drafts that aren't public yet. It is ignored by git.
