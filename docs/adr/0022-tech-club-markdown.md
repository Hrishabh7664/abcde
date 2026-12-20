# ADR-0022 Tech Club Markdown

Status: Accepted

## Context
Maintainers publish technical notes with links and fenced code. Readers may open a note on mobile.

## Decision
Store Markdown source and render it through react-markdown as React elements. Skip raw HTML, retain the built-in URL filter and omit remote images. Use the same renderer for preview and publication. Load this UI only on Tech Club.

## Consequences
No HTML injection path is needed. Test unsafe links and HTML alongside headings and code. Track Markdown parser updates in the web workspace.
