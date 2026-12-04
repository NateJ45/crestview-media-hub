// Light / dark / system choice. Stored in the readable `theme` cookie (no secret in it);
// hooks.server.ts writes it into <html data-theme> so the first paint is right. Absent =
// follow the device. docs/DESIGN.md "Theme".
export const THEME_COOKIE = 'theme';
export const THEME_MAX_AGE = 60 * 60 * 24 * 365;

export type Theme = 'light' | 'dark';
export type ThemeChoiceValue = Theme | 'system';

/** Strict: only `light` or `dark` count; anything else means "follow the device". */
export function parseTheme(raw: string | null | undefined): Theme | null {
	return raw === 'light' || raw === 'dark' ? raw : null;
}

/** Reads the theme out of a `Cookie:` header or `document.cookie` string. */
export function themeFromCookieHeader(header: string | null | undefined): Theme | null {
	if (!header) return null;
	for (const part of header.split(/;\s*/)) {
		const eq = part.indexOf('=');
		if (eq > 0 && part.slice(0, eq) === THEME_COOKIE) return parseTheme(part.slice(eq + 1));
	}
	return null;
}

/** A same-origin path only (never `//host`, never a backslash); else the home page. */
export function safeNext(raw: string | null | undefined): string {
	if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/';
	if (/[\u0000-\u001f]/.test(raw)) return '/';
	return raw;
}

import { BAR, type Look } from './look';

/**
 * Puts the choice into the server-rendered page: `%theme.attr%` in src/app.html becomes
 * ` data-theme="dark"` (or nothing), and a forced theme swaps the two media-conditioned
 * theme-color metas for the one that matches, in the look's colours (src/lib/look.ts).
 */
export function applyThemeToHtml(html: string, theme: Theme | null, look: Look = 'public'): string {
	let out = html.replace('%theme.attr%', theme ? ` data-theme="${theme}"` : '');
	if (theme) {
		out = out.replace(
			/<meta name="theme-color" content="#[0-9a-fA-F]{6}" media="\(prefers-color-scheme: (?:light|dark)\)" \/>\s*/g,
			''
		);
		out = out.replace(
			'<link rel="manifest"',
			`<meta name="theme-color" content="${BAR[look][theme]}" />\n\t\t<link rel="manifest"`
		);
	}
	return out;
}

/** Client side: set the attribute and cookie at once, no reload. */
export function setTheme(choice: ThemeChoiceValue): void {
	const root = document.documentElement;
	const theme = parseTheme(choice);
	if (theme) root.setAttribute('data-theme', theme);
	else root.removeAttribute('data-theme');
	try {
		document.cookie = theme
			? `${THEME_COOKIE}=${theme}; Max-Age=${THEME_MAX_AGE}; Path=/; SameSite=Lax`
			: `${THEME_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
	} catch {
		/* cookies blocked: the choice still holds until the page is left */
	}
}

/** Client side, on load: a cached page may carry an old attribute; the cookie wins. */
export function syncThemeFromCookie(): void {
	const want = themeFromCookieHeader(document.cookie);
	const root = document.documentElement;
	if (want) {
		if (root.getAttribute('data-theme') !== want) root.setAttribute('data-theme', want);
	} else if (root.hasAttribute('data-theme')) root.removeAttribute('data-theme');
}
