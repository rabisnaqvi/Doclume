# Doclume

## Overview

Keep the page easy to read for an hour and the controls easy to understand in a second. Use [the product brief](PRODUCT.md) to judge new work. Compare the same paragraph, table and active control in all five themes before changing a shared style.

## Colors

[Core theme tokens](packages/core/css/themes.css) own the values. Use `--bg` for the page, `--surface` for controls and `--surface-2` for hover and quiet fills. Use `--text` for content and `--muted` for secondary text. Check the actual background behind every label. Reserve `--error` for failure feedback. Pair the color with a message and expose invalid fields to assistive technology.

Use `--accent` with `--accent-contrast` for pressed actions. An active search result has its own fill, foreground and underline. High Contrast keeps bright boundaries, outlined grips and a dark foreground on highlighted text.

## Typography

Library and Lamplight use Source Serif 4, an opening initial after the first-level heading and a short rule above sections. Manual and Console use Inter and compact technical headings. High Contrast prioritizes weight, size and separation. Preserve the theme’s measure and paragraph spacing. Use the UI face for actions and tabular digits for counts. Keep JetBrains Mono for code and compact search symbols.

## Layout

Use the shared reader and controls from core. Web keeps Find in the toolbar. VS Code floats it over the preview. At narrow widths put query and feedback together, with labeled options and navigation below. Keep the current match clear of the bar. Let oversized content scroll inside its own region. Show a fade only on an edge with more content.

## Elevation & Depth

Use theme shadows for floating surfaces. Preserve paper grain in the serif themes. Keep the reading column free of decorative panels.

## Shapes

Use `--control-radius`, `--control-size` and `--control-gap` for related controls. Keep the circular Clear icon distinct from Close. Keep resize grips visible at rest and enlarge their touch area on coarse pointers.

## Components

- Use `FindControls` and `useFind` from the core React entry. Clear keeps options and input focus. The host owns Close and Escape behavior.
- Keep visible names and accessible names aligned. Use the shared focus ring and give pressed, unavailable, loading, success and error states distinct feedback. Preserve meaning with reduced motion and without hover.
- Keep keyboard access to wide content. Restore focus, vertical position and the horizontal scroll offset after detail view closes.
- Keep the first action visible on small screens. Preserve a paste draft on accidental dismissal. Cancel discards it.

## Do's and Don'ts

Check the [gallery workflow](README.md#ui-review), then repeat the interaction in both hosts. Review at 320 px, editor split widths, desktop and browser zoom. Check contrast, keyboard order, focus return, touch and screen reader feedback. Keep intentional theme differences in core. Never ship gallery code or refresh screenshots without inspecting the change.

## Brand surfaces

Use the [brand tokens](assets/brand/tokens.css) and original illustrations for public brand pages. Use transparent engrossed Morris in the empty reader. Add a fine parchment edge in dark themes to keep his antennae visible. Keep reader controls and documents on the selected core theme.

Landing previews use the core renderer and theme styles in isolated panels. Scale their titles to the panel width so a narrow comparison still shows the opening paragraph. The standard preview uses neutral browser typography.
