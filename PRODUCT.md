# Doclume
<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People reading long Markdown documents in a browser and authors checking documentation or templates beside their source in VS Code. A phone, a narrow editor split and a full desktop are all ordinary reading environments.

## Product Purpose

Help readers understand a document and keep their place. They should be able to follow a section, find a term, inspect a dense table or diagram and return to the same passage.

## Positioning

One Markdown renderer serves two hosts. A reader can move between them and recognize the same document structure, theme, search options and detail interactions.

## Operating Context

On the web, readers open files, paste Markdown or resume a saved document. In VS Code, the preview follows the source. Search belongs in the web toolbar and floats in the editor preview. Host shortcuts and available space shape how readers reach the same actions.

## Capabilities and Constraints

Keep document rendering, shared controls and theme definitions in core. Hosts own placement, persistence and host commands. Support prose, code, templates, math, images, Mermaid and resizable tables. Keep comparison tools out of shipped builds.

## Brand Commitments

Preserve Doclume’s reading-first identity. Library and Lamplight suit long-form reading. Manual and Console suit technical material. High Contrast makes boundaries and state changes especially clear. Each theme supports the whole experience.

## Evidence on Hand

Use the Markdown coverage sample, the shared test fixtures and the two production readers to judge changes. Compare the same content and interaction across themes.

## Product Principles

- Let the document lead. Keep actions easy to find and make feedback explicit during use.
- Preserve the reader’s place, focus and choices across interruptions.
- Give the same action the same meaning in both hosts.
- Make failures understandable and leave a way to recover.

## Accessibility & Inclusion

Meet WCAG 2.2 AA in all five themes. Support keyboard navigation, screen readers, touch, zoom, reflow and reduced motion. Communicate important states without relying on color or hover alone.
