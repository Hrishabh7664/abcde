# Frontend review

Default to server components. Design mobile-first with bottom tabs and
[theme tokens](theming.md) only. Render loading, empty and error states for each view.
Use react-hook-form with a shared Zod resolver. Allow optimistic votes, bookmarks
and reactions only, with rollback on failure. Use one <Flair> component.
Test keyboard navigation, visible focus, accessible names, contrast and live error announcements.
