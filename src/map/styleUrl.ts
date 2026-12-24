/**
 * The base map: free OpenStreetMap vector tiles, no API key required. In a
 * module of its own as vite.config.ts also reads it, to have the page fetch
 * the style early.
 */
export const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'
