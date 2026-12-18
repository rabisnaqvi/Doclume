<div align="center">

[![Someone has to read all that Markdown. Morris the moth studies an open book.](assets/brand/marketing/social.png)](https://doclume.rabisnaqvi.workers.dev/)

# Doclume

**A Markdown reader for the web and your IDE.**

[Open Doclume](https://doclume.rabisnaqvi.workers.dev/) · [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=rabisnaqvi.doclume) · [Open VSX](https://open-vsx.org/extension/rabisnaqvi/doclume) · [Brand kit](https://doclume.rabisnaqvi.workers.dev/brand)

[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/rabisnaqvi.doclume?label=VS%20Code%20Marketplace&logo=visualstudiocode&logoColor=white&color=007ACC&style=flat-square)](https://marketplace.visualstudio.com/items?itemName=rabisnaqvi.doclume)
[![Installs](https://img.shields.io/visual-studio-marketplace/i/rabisnaqvi.doclume?label=installs&color=007ACC&style=flat-square)](https://marketplace.visualstudio.com/items?itemName=rabisnaqvi.doclume)
[![License: MIT](https://img.shields.io/github/license/rabisnaqvi/doclume?color=000&style=flat-square)](./LICENSE)

</div>

That implementation plan took twelve seconds to generate. You’re going to spend the next forty minutes deciding whether it’s a good idea.

[![Writing got faster. Reading didn’t. The Markdown source of The last train home beside the same passage in Lamplight.](assets/brand/marketing/launch.png)](https://doclume.rabisnaqvi.workers.dev/#film)

Use the outline to jump to the decision. Open a wide table, check the numbers and close it without losing your place. If the whole plan needs a read, switch on **Focus**.

<div align="center">

<a href="https://doclume.rabisnaqvi.workers.dev/#film"><img src="packages/web/public/doclume-poster.jpg" width="360" alt="Morris reads on as pages fly past his desk."></a>

[**Watch the film · 30 seconds**](https://doclume.rabisnaqvi.workers.dev/#film)

</div>

## Themes

It’s 11:58 on Friday night. The last train to Bell Street leaves in six minutes. The departures board says there are no more trains today.

[![One train. Five ways home. The Bell Street collection in all five themes.](assets/brand/marketing/collection.png)](https://doclume.rabisnaqvi.workers.dev/#themes)

[Try all five themes](https://doclume.rabisnaqvi.workers.dev/#themes). Turn on **Keep this document** to compare the same passage across themes. The links below open the original Markdown.

| Theme | Type | Sample |
| --- | --- | --- |
| **Lamplight** | Serif · dark | [The last train home](assets/brand/samples/lamplight.md) · Short story |
| **Library** | Serif · light | [The architecture of attention](assets/brand/samples/library.md) · Essay |
| **Manual** | Sans · light | [Designing for midnight](assets/brand/samples/manual.md) · Product spec |
| **Console** | Sans · dark | [Midnight departures](assets/brand/samples/console.md) · Code walkthrough |
| **High Contrast** | Sans · dark | [Getting home after dark](assets/brand/samples/contrast.md) · Accessibility review |

## Web app

[Open the reader](https://doclume.rabisnaqvi.workers.dev/read) and drop in a file or paste Markdown. No account needed.

Doclume saves your last document and reading position in this browser when storage is available. Choose **Close document** to clear the saved copy. Trying a sample leaves your own document and preferences intact.

<details>
<summary>Find shortcuts and reading tools</summary>

Press `Cmd+F` or `Ctrl+F` to search the document. Matches appear on the scrollbar. Press the shortcut again for the browser’s own Find.

- `Alt+C` toggles match case.
- `Alt+W` toggles whole words.
- `Alt+R` toggles regular expressions.

Check the word count and estimated reading time, then use the outline to jump between headings.

</details>

## VS Code extension

Install from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=rabisnaqvi.doclume), [Open VSX](https://open-vsx.org/extension/rabisnaqvi/doclume) or the terminal.

```sh
code --install-extension rabisnaqvi.doclume
```

Open a Markdown file and run **Doclume: Open in Doclume** from the Command Palette. The reader opens in the active editor group.

[Split the editor](packages/vscode/README.md#review-alongside-your-source) to keep the reader on the left while you edit on the right. Changes appear as you type. Each pane scrolls independently.

<details>
<summary>Shortcuts and theme settings</summary>

| Platform | Open in Doclume |
| --- | --- |
| macOS | `Cmd+K Cmd+Shift+L` |
| Windows / Linux | `Ctrl+K Ctrl+Shift+L` |

You can also click the book icon in the editor toolbar or right-click a file in Explorer.

Run **Doclume: Select Doclume Theme…** or **Doclume: Cycle Doclume Theme** from the Command Palette. Fonts ship with the extension. Auto follows your editor theme, using Manual for light workspaces and Console for dark ones.

```jsonc
{
  // auto | library | lamplight | manual | console | contrast
  "doclume.theme": "auto"
}
```

See the [extension guide](packages/vscode/README.md) for compatible editors and troubleshooting.

</details>

## Markdown

The web app and extension share the same renderer. [Try searching the spec for “Saturday” or exploring the route diagram.](https://doclume.rabisnaqvi.workers.dev/#features)

- Search text inside tables, code blocks and Mermaid diagrams.
- Resize table columns and zoom in on diagrams and images.
- Read task lists, syntax-highlighted code, KaTeX formulas, footnotes and definition lists.

**Supported files** include `.md`, `.prompt`, `.instructions`, `.chatagent` and `.skill`. Nunjucks, Jinja and Liquid templates show tags as tokens. Open `.njk`, `.nunjucks`, `.j2`, `.jinja`, `.jinja2`, `.liquid` or compound names like `post.md.njk`.

## Local development

```sh
pnpm install
pnpm dev
```

## UI review

Open `/gallery.html` on the printed local URL. Choose a document, search state and width to compare live components in the five themes. Scroll across the previews at fixed widths. Try a query, clear it and check that typing resumes in the field. The gallery is a development entry only.

Read [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md) before UI work. Run `pnpm check:ui` for literal colors in the host, gallery and shared Find styles. Run `pnpm test:gallery` for interactions and automated accessibility checks. Verify host placement and shortcuts in the web and VS Code suites.

## Testing

Run the full suite with `pnpm test` or choose a command below.

- `pnpm test:core`
- `pnpm test:web`
- `pnpm test:vscode:smoke`
- `pnpm test:vscode:visual`
- `pnpm test:vscode`

Use `pnpm test:update-snapshots` only when updating visual baselines.

For local test commands and snapshot maintenance notes, see [`tests/README.md`](./tests/README.md).

## License

[MIT](LICENSE) · [rabisnaqvi](https://github.com/rabisnaqvi)
