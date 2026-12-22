# Doclume

**Read the Markdown. Stay in your editor.**

Your agent just wrote a twelve-page implementation plan. You should probably read it.

![Make yourself comfortable. Morris naps beside the Console preview.](https://raw.githubusercontent.com/rabisnaqvi/doclume/main/assets/brand/marketing/extension.png)

[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=rabisnaqvi.doclume) · [Open VSX](https://open-vsx.org/extension/rabisnaqvi/doclume) · [Web reader](https://doclume.rabisnaqvi.workers.dev/)

## Give Markdown the whole editor

Open a Markdown file and run **Doclume: Open in Doclume** from the Command Palette. The reader opens in a new tab in the active editor group. Your source is one tab away.

![Midnight departures in the Console theme, with the source and reader tabs in one VS Code editor group.](https://raw.githubusercontent.com/rabisnaqvi/doclume/main/packages/vscode/images/reading.png)

## Review alongside your source

Drag the Doclume tab to the left edge of the editor. When the left half highlights, drop it there. Edit the Markdown on the right and watch the preview update as you type.

Each pane scrolls independently. Keep the test cases in view while you edit the lookup further down the file.

![The Doclume reader on the left and the editable Markdown for Midnight departures on the right.](https://raw.githubusercontent.com/rabisnaqvi/doclume/main/packages/vscode/images/reviewing.png)

## Inside the reader

- Find a name in a paragraph, a code block, a table or a Mermaid diagram.
- Resize a column or open the full table without losing your place.
- Zoom in on diagrams and images, then return to the same passage.
- Read task lists, syntax-highlighted code, KaTeX formulas, footnotes and definition lists.

The extension and the [web reader](https://doclume.rabisnaqvi.workers.dev/) share the same Markdown renderer.

## Five themes. Zero Comic Sans.

![The Bell Street collection in all five themes](https://raw.githubusercontent.com/rabisnaqvi/doclume/main/assets/brand/marketing/collection.png)

| Theme | Mode | Best for |
|-------|------|----------|
| **Library** | Serif · light | Long reads, essays, changelogs |
| **Lamplight** | Serif · dark | Late-night reading, warm amber tones |
| **Manual** | Sans · light | Specs, READMEs, API docs |
| **Console** | Sans · dark | Technical docs, IDE-style |
| **High Contrast** | Sans | Accessibility, WCAG |

**Auto** follows your editor theme. Light workspaces use Manual and dark workspaces use Console.

---

## Get started

Search for `rabisnaqvi.doclume` in Extensions and select **Install**.

With a [supported file](#supported-file-types) open, use one of these shortcuts.

- **Mac:** `Cmd+K Cmd+Shift+L` (VS Code) · `Cmd+Shift+Alt+L` ([Grok Build](#grok-build-formerly-cursor))
- **Windows / Linux:** `Ctrl+K Ctrl+Shift+L` (VS Code) · `Ctrl+Shift+Alt+L` (Grok Build)

You can also click the book icon in the editor toolbar or right-click in the editor or Explorer and choose **Open in Doclume**.

## Find in the preview

With a preview tab active, press `Cmd+F` / `Ctrl+F` for the find bar (also in compatible editors such as Grok Build (formerly Cursor) and Antigravity). A selected word seeds the query.

- `Enter` / `Shift+Enter` — next / previous hit · `F3` / `Shift+F3` — same, even after closing the bar · `Esc` — close
- `Alt+C` match case · `Alt+W` whole word · `Alt+R` regular expression
- Your search stays active as you edit the source.

If the preview isn't focused, run **Doclume: Find in Preview** from the Command Palette. It searches the preview you used last.

Highlighting uses the CSS Custom Highlight API (VS Code and its compatible editors ship a Chromium that supports it).

## Commands

| Command | What it does |
|---------|--------------|
| `Doclume: Open in Doclume` | Open Markdown preview in a new editor tab |
| `Doclume: Select Doclume Theme…` | Pick theme from quick-pick list |
| `Doclume: Cycle Doclume Theme` | Rotate through all themes in order |
| `Doclume: Find in Preview` | Open the find bar in the most recently focused preview |

---

## Configuration

```jsonc
{
  // auto | library | lamplight | manual | console | contrast
  // auto follows VS Code light/dark: light → Manual, dark → Console
  "doclume.theme": "auto",
  // Anonymous repeat-usage counts (see Privacy). Off stops counting locally too.
  "doclume.shareAnonymousUsage": true
}
```

Settings apply workspace-wide when a workspace is open, globally otherwise.

---

## Supported file types

`.md` · `.prompt` · `.instructions` · `.chatagent` · `.skill` · Nunjucks / Jinja / Liquid templates (`.njk`, `.nunjucks`, `.j2`, `.jinja`, `.jinja2`, `.liquid`, also `post.md.njk`)

Template tags are shown, never executed: `{{ … }}` and inline `{% … %}` render as pills, a `{% … %}` on its own line becomes a marker, comments are hidden. Doclume does not change the language mode of template files, so Nunjucks / Jinja / Liquid extensions keep their highlighting.

---

## Troubleshooting

### Grok Build (formerly Cursor)

**Toolbar icon missing?** Since version 2.1 (back when it was still Cursor), editor title actions are hidden by default. Open the `…` menu on the editor tab → **Configure Icon Visibility** → enable **Open in Doclume**. The command still works via palette, context menu, or the shortcut below.

**`Cmd+K` does nothing?** Grok Build binds `Cmd+K` to inline edit, so the VS Code-style chord `Cmd+K` then `Cmd+Shift+L` never reaches Doclume. Use **`Cmd+Shift+Alt+L`** instead (or rebind **Doclume: Open in Doclume** in Keyboard Shortcuts).

## Testing

Run the VS Code-specific checks with:

- `pnpm test:vscode:smoke`
- `pnpm test:vscode:visual`
- `pnpm test:vscode`
- `pnpm --filter doclume build:webview`

## Privacy

Doclume previews render locally; your documents never leave your machine. If you answer the one-time “Enjoying Doclume?” prompt in the preview, Doclume counts that single click anonymously (thumbs up or down, VS Code) to improve the reader. Nothing about your document is sent with it. The full **Doclume: Give Feedback** command only opens GitHub Discussions in your browser.

Doclume also counts distinct days this VS Code profile has a qualifying read (30 seconds with a real document of 300+ words visible in the preview), kept only on your machine, and sends one anonymous count when the total reaches 1, 2, 5 or 10 days. Only that milestone number, “vscode” and a schema version are sent — no identifiers, document information or reading history; the hosting provider sees the request itself (such as its time and network address) only to answer it. Turn it off with `"doclume.shareAnonymousUsage": false` (days read while off are not counted); a VS Code telemetry level other than `all` also turns it off.

## License

MIT · [rabisnaqvi](https://github.com/rabisnaqvi)
