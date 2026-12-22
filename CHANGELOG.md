# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Monorepo releases use one version across the repo root, `@doclume/core`, `@doclume/web`, and the `doclume` VS Code extension (`pnpm bump` moves `## [Unreleased]` into `## [x.y.z] - date` in this file).

## [Unreleased]

## [0.4.4] - 2026-12-22

### Added
- Anonymous repeat-usage counts in the web reader and VS Code preview: Doclume counts distinct days with a qualifying read (30 seconds with a real 300+ word document visible; built-in samples excluded) locally on your device, and sends one anonymous count — only the milestone (1, 2, 5 or 10 days), the host and a schema version — when a total is reached. No identifiers, document information or reading history are sent, and counts are per browser/VS Code profile, so they are directional rather than a user count. Web opt-out is the “Share anonymous usage counts” toggle in the Privacy dialog (landing page or reader footer), and browsers sending Do Not Track are honored; in VS Code, set `doclume.shareAnonymousUsage` to false (a telemetry level other than `all` also turns it off). Opting out stops local counting too, including in other open tabs of the same browser.

## [0.4.3] - 2026-12-21

### Added
- After you finish a substantial document (or read halfway for a while), Doclume now asks once "Enjoying Doclume?" in the web reader and VS Code preview. Thumbs up or down leads to a prefilled GitHub Discussions feedback post, the click is counted anonymously (nothing about your document is sent), and dismissing or answering settles the prompt forever on that device. **Give feedback** is also available as a permanent footer link on the web and as the **Doclume: Give Feedback** command in VS Code.

## [0.4.2] - 2026-12-21

### Fixed
- VS Code previews now follow supported documents changed by agents or other tools outside the editor, including atomic file replacements, without overwriting unsaved source edits.

## [0.4.1] - 2026-12-18

### Added
- The homepage and brand kit now include readable HTML and structured data for search engines, a sitemap and Markdown links for AI assistants. Each page has its own social preview text. The reader requests no indexing and keeps document names and contents out of previews.

### Fixed
- Closing a document in one browser tab leaves a different document saved by another tab intact.
- If browser storage is full or unavailable, the web reader warns you and keeps the document open without replacing your last saved copy. The warning stays with the document when you return from home or a sample.
- Reader and brand kit links ending in a slash or `.html` now open the correct page in local previews.

## [0.4.0] - 2026-12-18

### Added
- Find in the web reader and VS Code preview, including compatible editors such as Grok Build (formerly Cursor) and Antigravity: `Cmd/Ctrl+F` (or **Doclume: Find in Preview**) opens a themed bar with match count, next/previous (`Enter` / `Shift+Enter`, `F3` / `Shift+F3`), and match case / whole word / regex toggles (`Alt+C` / `Alt+W` / `Alt+R`). A short selection seeds the query, it survives source edits, and the circled × clears it without losing focus or options. Web search adds `aria-live` status ("3 of 12", "No results", "Invalid pattern") and scrollbar tick marks; at ≤880px wide the panel opens below the toolbar.
- Search matches text inside Mermaid diagrams (hits re-resolve once an unrendered diagram renders), across inline markup such as `hello **world**`, and opens a collapsed `<details>` around the active hit, while ignoring the hidden KaTeX MathML copy and code-block chrome. Regex runs are time-limited ("Pattern too slow" instead of freezing), and whole-word search treats accented and non-Latin letters as word characters, so `caf` no longer matches inside `café`.
- Scrollable tables, code blocks and display math fade the edge with more content, so horizontal overflow is visible without a scrollbar. The fade appears only when content actually overflows and follows scrolling (`scroll-affordance.ts` in `@doclume/core`, shared by both readers).
- Markdown tables support pointer, touch and keyboard column resizing in both readers. A visible grip sits beneath each heading, the resized column stays highlighted until the next click or tap, and wide tables still scroll horizontally.
- Nunjucks, Jinja and Liquid templates with a markdown body (`.njk`, `.nunjucks`, `.j2`, `.jinja`, `.jinja2`, `.liquid`, including compound names such as `post.md.njk`) open in both readers. Tags are shown, never executed: `{{ … }}` and inline `{% … %}` render as pills, a lone `{% … %}` becomes a block marker (or a table row), `{# … #}` and Liquid comments are hidden, `{% raw %}` bodies render as plain markdown, and fenced/indented code is untouched — while tags inside inline code still show as pills. Heading attributes such as `{#intro}` are not mistaken for comments, reading time ignores tags, plain markdown renders exactly as before, and VS Code leaves template language modes to existing extensions.
- Images, Mermaid diagrams and Markdown/raw-HTML tables open in a shared accessible detail viewer in both readers, with fit-to-view, bounded zoom, pan in both directions, scrolling, table resizing, keyboard controls, and focus/scroll restoration on close.
- Optional reader tour of themes, Find and Focus in the web reader, replayable from the theme menu.
- Landing page: watch the 30-second film with captions, then replay it, open a document or try a sample. Interactive examples cover a timetable comparison (raw Markdown, standard preview, Doclume, and the full table in place), Find/diagram/Focus demos, and editing Markdown beside a live Console preview with reset and IDE download/suggest-another-editor links. "Keep this document" compares all five themes on one Bell Street sample.
- Reader navigation from the home page: open a sample in one click, resume with Continue reading at the same spot, or bookmark `/read`. Returning home keeps your document; samples use separate settings, Close document clears the saved copy, and section links and browser Back return to the relevant preview. The privacy policy is reachable from Morris's introduction, and the footer logo returns to the top.
- Brand kit at `/brand`: browse and download individual logos, Morris illustrations and the five-theme collection image, or download the [brand kit](packages/web/public/brand/doclume-brand-kit.zip) and [illustrated guidelines](packages/web/public/brand/doclume-guidelines.pdf). Both include motion and sound guidance, and the kit includes the music licence.
- Morris the moth is now the face of Doclume: web reader (the empty reader shows him reading against the selected theme), adaptive favicon, extension icon and VS Code preview tab. Shared links, the README and extension listings use the Doclume artwork.

### Changed
- Search lives in `@doclume/core` (`findMatches`, `paintHighlights`, `useFind` at `@doclume/core/react`), shared by web and VS Code. Highlights use the CSS Custom Highlight API instead of wrapping hits in `<mark>`, so the rendered DOM is not mutated; older browsers (pre-Chromium 105 / Safari 17.2 / Firefox 140) keep navigation and count without highlights. Input is debounced (150 ms), hits cap at 5,000 ("5000+"), and `Cmd/Ctrl+Shift+F` (focus mode) no longer also focuses search.
- Find controls match across both readers, with labeled options on narrow screens, clearer focus and theme-specific error colors. The web start screen keeps supported file formats under a disclosure.
- `@doclume/core` owns the supported extension list (`SUPPORTED_EXTENSIONS`, `detectDocumentKind`, `isSupportedFilename`); the web picker and VS Code extension use it instead of their own copies, so VS Code also previews `.markdown`, `.mdown` and `.mkdn`. `renderDocument` takes an optional `{ kind }`.
- Table grips, section spacing and secondary text adjusted across the five themes; keyboard users can scroll wide content and navigate the theme menu, and closing table detail restores the horizontal reading position.
- Reader consistency: "Try a sample" opens the same Bell Street essay as the home page and keeps the selected theme, the topbar no longer repeats the filename (the reader header still shows it), action labels match the landing page including "Open in reader" for Paste and the film's play button, and the footer is shorter. Dismissing Paste (Escape, Close, outside click) keeps the draft, and failed file/sample loads show a recovery message.
- Extension listing shows both layouts — reading in one tab or reviewing edits in a split editor — and the landing page introduces them. The Library sample in the brand kit and marketing previews opens with a magazine-style essay about the last train to Bell Street.
- A Mermaid diagram that fails to render now shows an inline error with its message above the source, instead of silently staying as raw text (both readers).
- Dependencies updated to latest majors (React 19, Vite 8, Vitest 5, TypeScript 7, marked 18, Mermaid 12, KaTeX 0.19, `@vscode/vsce` 4, `ovsx` 1.4; `@doclume/core` accepts React 18 or 19), clearing all `pnpm audit` findings (116 → 0; only DOMPurify, Mermaid and KaTeX ship to users).

### Fixed
- Table headers follow the column alignment authored in the Markdown separator row (`:---`, `:---:`, `---:`) instead of always sitting left. Raw HTML tables likewise honor an authored `align` attribute and otherwise align left, instead of always centering.
- Mermaid diagrams that lazy-load shared CSS (flowcharts, Gantt, others) no longer show as plain text in the VS Code preview: the webview build now uses relative asset URLs instead of root-absolute ones VS Code refuses, restoring the diagram chunks and bundled fonts, and the preview CSP allows inlined `data:` fonts (KaTeX).
- Detail viewer fixes: every edge stays reachable when zoomed, Fit fills the width for images and preserves readable diagram/table text, Mermaid keeps vector rendering with a visible Open diagram button, the Manual demo keeps the viewer inside the preview with the theme preserved, closing preserves reader scroll position and Find highlights, shortcuts stay inside the viewer, zoomed table resizing does not change neighboring widths, authored thumbnails fill the viewer, links with images still navigate, raw HTML tables fit inline with keyboard controls, images opened from the table viewer keep their zoom, and the Open full table button stays put while a wide table scrolls.
- Both readers preserve native checkbox labels and authored accessibility attributes on scrollable content.
- Direct links and reloads at `/read` and `/brand` open the right page on Cloudflare.

## [0.3.1] - 2026-06-10

### Fixed
- Failed document renders now show a global error workspace instead of fake reading stats, with retry/open/paste recovery actions.
- Removed first-paint theme flash and reader shell restructuring by applying the saved theme before boot and keeping loading chrome stable while documents render.
- Heading dividers no longer stack with adjacent horizontal rules in rendered markdown.

## [0.3.0] - 2026-05-24

### Added
- Admonition blocks — GitHub-style `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, and `[!CAUTION]` blockquotes now render as styled callouts with icons, themed per each of the five themes.
- Code block copy button and language label — code blocks now show an always-visible header on desktop and touch devices, with the language label on the left and a copy control on the right. Syntax-highlighted blocks now scroll horizontally without showing a scrollbar.

### Fixed
- Mermaid fences are now case-insensitive during markdown rendering, so `Mermaid` and `MERMAID` render as diagrams instead of highlighted code.
- Mermaid diagrams failed to render on first open in VS Code and Cursor; diagrams now initialize reliably via visibility-aware deferred rendering with bootstrap parsing and do not duplicate work when visibility or resize rechecks fire during an in-flight render.
- Reader TOC state no longer resets when Mermaid bootstrap re-renders markdown; math-ready events now refresh rendered HTML without churning the TOC array or clearing search/active heading state.
- Upgraded `qs` to `^6.15.2` via a pnpm override to address the known vulnerability.
- Aligned the repo and CI to pnpm 11 so frozen installs no longer fail the lockfile config check under `ci:local`.

## [0.2.0] - 2026-05-20

### Added

### Changed
- Markdown rendering now strips front matter, preserves inline formatting in definition lists, and handles code blocks more safely.
- Mermaid diagrams are initialized up front so the first diagram renders reliably.
- The web preview now uses a refreshed reader-style layout with sidebar navigation.
- The VS Code viewer now shares the updated markdown and Mermaid rendering behavior for more consistent previews.

## [0.1.1] - 2026-05-16

Prior releases were not tracked here. For history before this file, see `git log`.
