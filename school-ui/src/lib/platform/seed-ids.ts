/**
 * With Cache Components a dynamic route must prerender at least one param. Pages under `[id]`
 * render a shell for this placeholder at build time; real ids (UUIDs from school-api) render on
 * demand and the client component loads the record. Server-safe: no React imports.
 */
export const PLACEHOLDER_ID = '00000000-0000-0000-0000-000000000000'
export const placeholderParams = () => [{ id: PLACEHOLDER_ID }]
