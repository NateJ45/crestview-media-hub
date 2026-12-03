// Text size: Compact (14px body, 32px buttons, 36px rows, for fitting more on a desktop
// screen), Standard (the default sizes) or Large (18px body, 52px buttons, 56px rows).
// Stored in the readable `text` cookie (no secret in it); hooks.server.ts writes it into
// <html data-text> so the first paint is right, exactly like the theme (src/lib/theme.ts).
// Absent = Standard. docs/DESIGN.md "Text size".
export const TEXT_COOKIE = 'text';
export const TEXT_MAX_AGE = 60 * 60 * 24 * 365;

export type TextSize = 'compact' | 'standard' | 'large';
/** The sizes that set an attribute; Standard is the absence of one. */
export type SetTextSize = 'compact' | 'large';

/** Strict: only `compact` and `large` count; anything else (including `standard`) means Standard. */
export function parseTextSize(raw: string | null | undefined): SetTextSize | null {
	return raw === 'large' || raw === 'compact' ? raw : null;
}

/** Reads the choice out of a `Cookie:` header or `document.cookie` string. */
export function textFromCookieHeader(header: string | null | undefined): SetTextSize | null {
	if (!header) return null;
	for (const part of header.split(/;\s*/)) {
		const eq = part.indexOf('=');
		if (eq > 0 && part.slice(0, eq) === TEXT_COOKIE) return parseTextSize(part.slice(eq + 1));
	}
	return null;
}

/** `%text.attr%` in src/app.html becomes ` data-text="large"` or `"compact"` (or nothing). */
export function applyTextSizeToHtml(html: string, size: SetTextSize | null): string {
	return html.replace('%text.attr%', size ? ` data-text="${size}"` : '');
}

/** Client side: set the attribute and cookie at once, no reload. */
export function setTextSize(choice: TextSize): void {
	const root = document.documentElement;
	const size = parseTextSize(choice);
	if (size) root.setAttribute('data-text', size);
	else root.removeAttribute('data-text');
	try {
		document.cookie = size
			? `${TEXT_COOKIE}=${size}; Max-Age=${TEXT_MAX_AGE}; Path=/; SameSite=Lax`
			: `${TEXT_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
	} catch {
		/* cookies blocked: the choice still holds until the page is left */
	}
}

/** Client side, on load: a cached or prerendered page may carry an old attribute; the cookie wins. */
export function syncTextSizeFromCookie(): void {
	const want = textFromCookieHeader(document.cookie);
	const root = document.documentElement;
	if (want) {
		if (root.getAttribute('data-text') !== want) root.setAttribute('data-text', want);
	} else if (root.hasAttribute('data-text')) root.removeAttribute('data-text');
}
