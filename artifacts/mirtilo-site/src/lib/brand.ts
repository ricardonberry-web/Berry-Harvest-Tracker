/** Single source of truth for the product name and brand colours. */
export const APP_NAME = "MirtiloTrack";
export const APP_TAGLINE = "Sistema de Gestão de Colheita";
export const APP_FOOTER = `${APP_NAME} — ${APP_TAGLINE}`;

/**
 * Hex equivalents of the CSS theme tokens, for places that cannot read CSS
 * variables (PNG/PDF exports are built off-DOM with inline styles).
 * Keep in sync with `--primary` / `--success` in index.css.
 */
export const BRAND = {
  primary: "#4039ee",
  primaryDark: "#2a2399",
  primarySoft: "#eeeefe",
  primaryBorder: "#c9c7fa",
  success: "#059669",
} as const;

/**
 * Where "Abrir a app" points. Set VITE_APP_URL at build time to the deployed
 * MirtiloTrack app; without it the button is hidden.
 */
export const APP_URL: string = import.meta.env.VITE_APP_URL ?? "";
