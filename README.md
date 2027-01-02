# Tiny Clips Website

This repository contains the static marketing website for Tiny Clips, published at **https://tinyclips.app**.

## Links

- Website: https://tinyclips.app
- Microsoft Store: https://apps.microsoft.com/detail/9ndt5p7lcjwg
- Mac App Store: https://apps.apple.com/us/app/tiny-clips/id6759208660?mt=12
- Main app repository: https://github.com/jamesmontemagno/tiny-clips

## What is in this repo?

| Path                                                           | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `site/index.html`                                              | Homepage: platform-aware hero with screenshot editor, Studio, and Agent Control previews, highlights, the 3.0 handoffs section (`#handoffs`), platform-aware install section, interactive demo, features, shortcuts, gallery, video, trust, FAQ. Also holds all SEO metadata and JSON-LD (`SoftwareApplication`, `FAQPage`, `VideoObject`, `Organization`).                                                                          |
| `site/agents.html`                                             | Agent Control setup guide. Keep it in sync with `docs/agent-integration.md` and `docs/agent-plugin.md` in the app repository.                                                                                                                                                                                                                                                                                                        |
| `site/nightly.html`                                            | Nightly downloads, updates, and separate Agent CLI pairing. Linked from the homepage install section and the shared docs sidebar. The release links are static; site checks do not fetch the feeds.                                                                                                                                                                                                                                  |
| `site/whatsnew.html`                                           | Curated release highlights from 2.0 to 2.5 plus 3.0, linked from the homepage hero and footer.                                                                                                                                                                                                                                                                                                                                       |
| `site/docs.html`, `site/docs-*.html`                           | Documentation home (top features) and one page per topic. Every docs page, including `agents.html`, repeats the same left page list, and topic pages have a right-hand "On this page" list. Illustrations are inline SVG (`.doc-figure`) drawn with the `--mock-*` tokens so they follow the theme. There is no build step, so add a new page to the list on every docs page and to `sitemap.xml`; `tests/site.spec.js` checks this. |
| `site/styles.css`                                              | Site design system and page styles.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `site/demo.css` / `site/demo.js`                               | The interactive "Try Tiny Clips" simulator: a fake Windows/macOS desktop with the tray flyout / menu bar menu, capture picker, region/window/screen selection, scrolling capture, OCR, screenshot editor (annotations, redaction, backgrounds, export frames), recording with webcam + teleprompter overlays, video/GIF trimmer, Clips Library, and Settings. Self-contained, no dependencies.                                       |
| `site/script.js`                                               | Platform detection (hero download label, store links, install tab), hero preview tabs, 3.0 handoff tabs and Demo Kit toggles, copy buttons, mobile nav, active-section nav, gallery lightbox.                                                                                                                                                                                                                                        |
| `site/theme.js`                                                | Pre-paint theme restoration, accessible light/dark switch, and saved preference synchronization.                                                                                                                                                                                                                                                                                                                                     |
| `site/privacy.html`, `site/terms.html`, `site/404.html`        | Legal and error pages.                                                                                                                                                                                                                                                                                                                                                                                                               |
| `site/assets/`                                                 | App icon, official store badges (`badge-microsoft-store.svg`, `badge-mac-app-store.svg`), screenshots, promo video, OG image.                                                                                                                                                                                                                                                                                                        |
| `site/robots.txt`, `site/sitemap.xml`, `site/site.webmanifest` | Discovery and manifest files.                                                                                                                                                                                                                                                                                                                                                                                                        |
| `DESIGN.md`, `PRODUCT.md`                                      | Design system and product brief that guide changes to the site.                                                                                                                                                                                                                                                                                                                                                                      |

## Working locally

The site is plain HTML/CSS/JS. Serve the `site/` folder with any static server, for example:

```powershell
npm install
npm run serve        # http://127.0.0.1:8765/
```

## Checks

The same checks run in CI (`.github/workflows/ci.yml`) on every pull request and push to `main`:

| Command                | What it does                                                                                                                                                                                                                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint:html`    | Validates every page with [html-validate](https://html-validate.org/) (`.htmlvalidate.json`).                                                                                                                                                                                                       |
| `npm run lint:css`     | Lints stylesheets with stylelint (`.stylelintrc.json`).                                                                                                                                                                                                                                             |
| `npm run lint:js`      | Lints `site/*.js` with ESLint (`eslint.config.js`).                                                                                                                                                                                                                                                 |
| `npm run check:format` | Verifies Prettier formatting; `npm run format` fixes it.                                                                                                                                                                                                                                            |
| `npm run check:links`  | Crawls the locally served site and fails on broken internal links (needs `npm run serve` running).                                                                                                                                                                                                  |
| `npm run test:e2e`     | Playwright smoke tests in `tests/` — loads every page, checks SEO/store links, install tabs, lightbox, mobile nav, and drives the interactive demo end to end (screenshot → editor → save, video with webcam/teleprompter → trimmer, scrolling capture, OCR, Clips Library). Starts its own server. |
| `npm test`             | Lint + e2e.                                                                                                                                                                                                                                                                                         |

CI also validates `sitemap.xml`, `robots.txt`, the web manifest, the canonical URL, both store links, and that every JSON-LD block parses.

First run of the e2e tests needs a browser: `npx playwright install chromium`.

## Appearance and accessibility

The site defaults to light, independent of OS appearance. Every page has a **Dark mode**
toggle with a keyboard-accessible pressed state. The explicit choice is saved in
`localStorage` (`tiny-clips-theme`), restored before styles load, and synchronized across
open tabs. If storage is blocked, switching still works for the current page; without
JavaScript, the site stays light and hides the inactive toggle. Browser chrome follows
the selected theme; the install manifest retains its light launch canvas. Product
screenshots, official store badges, and the simulated app's native colors are preserved.

`tests/accessibility.spec.js` runs axe WCAG A/AA checks (through WCAG 2.2) on all pages
in both themes at desktop and mobile widths, plus alternate install content, expanded FAQ, mobile
navigation, and the gallery lightbox. It also covers keyboard focus, skip navigation,
320px reflow, forced-colors focus outlines, reduced-motion video behavior, and the
no-JavaScript light theme. `tests/theme.spec.js` covers keyboard switching, persistence
across pages/reloads, blocked storage, cross-tab updates, and header layout. These
checks complement, not replace, manual assistive
technology review.

On small screens the interactive desktop scrolls sideways at native size so controls
remain readable and touch-sized. Reduced motion stops hero autoplay; the video's
manual controls remain available. See `DESIGN.md` for palette and accessibility rules.

The hero's Studio tab is a noninteractive illustration: the Annotate tool, canvas arrow,
highlight, and emoji correspond to timed blocks in an Annotations lane alongside Screen
and Camera. Its accessible description includes the illustrated annotation timing.

## Keeping the site in sync with the app

When a new Tiny Clips release ships, check:

- **Feature lists** in the Highlights, Features, and FAQ sections of `site/index.html`.
- **Version / size claims** (Windows ~21 MB MSIX, Mac ~4 MB) and OS requirements.
- **Install commands** (`winget install Refractored.TinyClips`, Homebrew tap) and store links.
- **Demo parity**: if a user-visible capture feature lands in the app, consider mirroring it in `site/demo.js`.
- **Agent Control guide**: commands, permissions, and troubleshooting in `site/agents.html` against the app repository's `docs/agent-integration.md` and `docs/agent-plugin.md`.
- **Documentation**: feature behavior, labels, and shortcuts in `site/docs-*.html` against the app's changelogs and in-app Guide.
- `lastmod` dates in `site/sitemap.xml`.

The homepage's Polish and Studio feature lists highlight new 2.4 features and mark 3.0 features as "New in 3.0".
The release history in `site/whatsnew.html` shows the two newest entries by default: 3.1, then 3.0.
Keep articles newest first and move older links into **Past releases**. Their fragment links reveal the selected article without JavaScript. Check the app's
[macOS changelog](https://github.com/jamesmontemagno/tiny-clips/blob/main/CHANGELOG.md)
and [Windows changelog](https://github.com/jamesmontemagno/tiny-clips/blob/main/windows/CHANGELOG.md)
when updating release details. Keep the availability copy in sync on both pages.
Historical highlights summarize the major-version release family rather than every patch, and retain platform-specific limitations.
The release page uses labeled inline SVG product illustrations for layered narration and Magnify, annotation tools, video plans, Studio projects, local captions and permissions, and the editable capture workflow.
They reuse the documentation's `--mock-*` theme tokens, stay readable on mobile, and are explicitly identified as illustrations rather than app screenshots.

### Tiny Clips & Agent Control 3.1 (MCP toolsets, pairing, prompts)

The MCP improvements from the app repository's `agent/CHANGELOG.md` "Unreleased" section are written as available in Tiny Clips & Agent Control 3.1, with "New in 3.1" tags: the `#whats-new-mcp`, `#toolsets` (with `#read-only`), and `#mcp-prompts` sections of `site/agents.html`, plus short notes in its plugin, pairing, security, and troubleshooting sections, the homepage Agent Control caption, and the `docs.html` Agent Control card. Do not merge before 3.1 is live. The existing setup steps are unchanged.

Before or when merging:

- Confirm the tool counts and token sizes in the `#toolsets` chart against the shipped release (92 is the Windows count, counted with the o200k tokenizer), and confirm the app's Agent Control settings tips (pair from your agent, the `essentials` hint, MCP Skills) shipped in 3.1.
- Add the shipped version to the unversioned `dnx TinyClips` pin note in `#toolsets` if you want to name it.
- Refresh `lastmod` in `site/sitemap.xml` for the pages you touched.
- The `#v3-1` entry in `site/whatsnew.html` and the "New in 3.1" tags in `docs-studio.html` (`#music`), `docs-help.html` (`#language`), `docs-editor.html` (`#open`, `#images`), `docs-capture.html` (`#shortcuts`) and `agents.html` (What agents can do) are written from the app's Unreleased changelogs. Confirm each against the shipped 3.1 changelogs, especially the language list (the changelogs call the translations in progress, so the copy says "preview"). Image annotations were written from the app's in-progress `agents/screenshot-editor-image-annotation` branch, and Spotlight from the plan and shared spec in `agents/spotlight-annotation-planning` (no UI or changelog yet), so re-check their menu labels, defaults and agent details once they merge. For Spotlight, that means the tool name, the inspector labels (Shape, Tint, Opacity, Include background), the black 60% default, the one-per-screenshot and no-overlap-in-time rules, and whether Studio's Spotlight sits under Annotate.
- The homepage hero's "What's new" link still points at `#v3-0`. Repoint it to `#v3-1` if you want the hero to lead with 3.1.
- The 3D app icon is in `site/assets/app-icon-128.png`, `-256.png` and `-512.png`, resized from the app repo's `docs/icon.png` (the macOS-grid 3D master, which `shared/app_icons.py` writes). Regenerate them from that file if the icon changes, then run `python site/assets/generate_og_image.py` for the social card. The OG card and favicons use the same files.

### Tiny Clips 3.0

This change is written to merge together with the 3.0 release, so the copy says 3.0 is available now ("Available now" in `site/whatsnew.html`, "New in 3.0" tags elsewhere) and names no release date. Do not merge it before 3.0 is live in the stores. The homepage `#handoffs` section, the `#v3-0` entry in `site/whatsnew.html`, the `.doc-tag` pills and page-level notes in the docs, and the 3.0 FAQ entry (with its JSON-LD twin) all carry that wording.

Before or when merging:

- Confirm the 3.0 details against the shipped changelogs (the Unreleased sections were the source), including platform limits such as GIF size choices.
- Confirm that the region controls from [tiny-clips#877](https://github.com/jamesmontemagno/tiny-clips/pull/877) are in both store builds, and that the [magnifier fix](https://github.com/jamesmontemagno/tiny-clips/pull/876) is in the macOS build. If either misses launch, hold back the corresponding copy and links.
- Revisit the demo in `site/demo.js`, which still mirrors the 2.5 trimmer (Export frame).
- Consider adding 3.0 features to the `SoftwareApplication` description and refresh `lastmod` dates in `site/sitemap.xml`.

The gallery and docs use native Tiny Clips 3.0 windows with synthetic Alpine content from the
[store media campaign](https://github.com/jamesmontemagno/tiny-clips-marketing/blob/3d20c2a62206f00329e4395641bd3abb35445008/marketing/hype-video/store/README.md).
These are **pre-release** captures; compare both sets to the shipping apps before publishing.

To refresh them, export the uncaptioned windows as sRGB WebP in [`site/assets/screens/`](site/assets/screens/).
Keep screenshot dimensions, alt text, captions, JSON-LD and image sitemap URLs in sync. The lightbox
uses the same files without the thumbnail backdrop. Regenerate the social card with
`python site/assets/generate_og_image.py` (Pillow with WebP support). No build step or Git LFS is required to serve the site.

Suggested launch assets (not yet present):

- A short, captioned annotation demo: draw an arrow, bend it, change opacity, and place a pointer.
- A Studio screenshot showing the Plan sidebar with scripts and alternate takes alongside a multi-clip timeline.
- A short, captioned Studio walkthrough: start from a template, record or import segments, choose a take, reorder clips, and export.

## Web editor preview

`tiny-clips-mac` is the existing [submodule](.gitmodules) for the entire [app repository](https://github.com/jamesmontemagno/tiny-clips), despite its historical name. Its pinned `mobile/web` project is the Shiny WebAssembly photo editor, not the simulated desktop on the homepage. Open a local image or paste a screenshot with **Paste image**, ⌘V or Ctrl+V. Edits stay in memory unless you confirm **Save draft**. That draft then autosaves to IndexedDB, including the full source and editable layers. Version markers in local storage keep outdated previews out of other tabs. Reopen, rename or delete the draft in **Drafts in this browser**. The [privacy policy](site/privacy.html#web-editor) explains who can access drafts and when they can be lost. **Download** creates a flattened copy, not an editable backup. There is no upload, sync, backend or device OCR. The first download request offers a link back to the Mac and Windows install options in a new tab.

To build and test the combined site, use Node 22+ and the .NET SDK specified in `tiny-clips-mac/global.json`. Only the `wasm-tools` workload is required; the ordinary marketing site and its checks still need no .NET installation.

```sh
git submodule update --init --depth 1 -- tiny-clips-mac
(cd tiny-clips-mac && dotnet workload install wasm-tools)
npm ci
npm run build:pages
npx playwright install chromium
TEST_PAGES=1 npx playwright test web-editor.spec.js
npm run serve:pages
```

Open <http://127.0.0.1:8765/web/>. The directory redirect from `/web` preserves relative script, font and WebAssembly URLs. [The build](build-pages.js) recreates the ignored `_site/` directory from `site/` and places only published browser assets in `_site/web/`, including `_framework/`, `_content/` and the font license. It also inserts **Try the web editor** and explains paste and local autosave in the homepage hero. The standalone `site/` has no editor link, so clearing approval removes both the link and its destination. No submodule source or unused sign-in callback is served. Stop the local server before running the Pages test.

## Deployment

Only this repository [deploys to GitHub Pages](.github/workflows/deploy-pages.yml) at https://tinyclips.app. Pull requests and manual runs on other branches build and smoke-test `/web/` on loopback with read-only permissions; they never upload a Pages artifact or deploy. Only pushes to `main` and manual runs on `main` can deploy, through `github-pages`.

The editor is **opt-in**. Without the website repository Actions variable `APPROVED_WEB_EDITOR_SHA`, Pages deploys `site/` only. To release the editor:

1. Merge the app change first. In a website branch, fetch the reviewed **merged** app commit and pin it, especially if the app PR was squash-merged:

   ```sh
   git -C tiny-clips-mac fetch origin main
   git -C tiny-clips-mac switch --detach <merged-app-sha>
   git add tiny-clips-mac
   ```

2. Review the gitlink change in a website PR and check the staged editor. App updates never roll out automatically.
3. For promotion, set `APPROVED_WEB_EDITOR_SHA` to the full reviewed app SHA in the website repository's **Settings → Secrets and variables → Actions → Variables**. Merge the website change or run the Pages workflow on `main`. A nonempty SHA that differs from the pin stops deployment and leaves the live site unchanged. A match publishes the tested site with the editor at `/web/`.

To roll back, restore the previous gitlink and approved SHA. To remove the editor only, clear the variable and redeploy `main`.
