// The public worship page (/worship) stays dark until the hub's `bandRota` setting is on: its
// words are starting guesses that the Worship Director checks first (docs/WORSHIP-PUBLIC-PLAN.md),
// so nothing unchecked is public, linked, in the sitemap or in the Menu. While it is off, /worship
// is the temporary 307 to the workspace (moved.ts), exactly as before the page existed.
export const worshipPublicOn = (settings: { bandRota?: boolean } | null | undefined): boolean =>
	settings?.bandRota === true;
