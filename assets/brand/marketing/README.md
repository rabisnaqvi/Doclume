# Doclume marketing assets

Edit the copy and Morris poses in [templates.html](templates.html) and the layouts in [templates.css](templates.css). The generator fills in the logos, signatures, source excerpt and reader images. Preview the exported PNGs.

From the repo root, with dependencies installed and Node 22.18+ or 24+, run

```sh
pnpm exec playwright install chromium
pnpm --filter doclume build:webview
node scripts/gen-marketing.mjs
```

Rebuild the webview after reader changes. For copy or artwork edits, rerun just the last command. It overwrites all seven PNGs in this folder.

| Asset | Pixels | Use |
| --- | --- | --- |
| [Social](social.png) | 1200 × 630 | Link previews and README |
| [GitHub](github.png) | 1280 × 640 | Repository social preview |
| [Launch](launch.png) | 1200 × 630 | Markdown alongside Lamplight |
| [Extension](extension.png) | 1200 × 630 | Marketplace README with Console |
| [Morris](morris.png) | 1200 × 630 | Campaign announcements |
| [Collection](collection.png) | 1976 × 690 | Five themes and their [samples](../samples/) |
| [Release](release.png) | 1200 × 630 | Example announcement for the table viewer |

For a release, edit the article with id `release`. Keep the headline to two short lines and the caption to one. Choose a [Morris pose](../morris/) that suits the feature. After rendering, check the text clears the illustration at half size. Save a versioned copy of the PNG before preparing another release.

## Public downloads

From a full repo checkout with Chromium and the `zip` command installed, run `node scripts/gen-brand-kit.mjs` after changing the artwork, samples, guidelines or licence. The script prints the [brand guidelines](../README.md) with one chapter per page and rebuilds the ZIP in `packages/web/public/brand/`. Check both downloads on `/brand`. Keep the ZIP below 25 MiB. The film and PDF are served separately.
