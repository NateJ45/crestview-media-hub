// Where an editor's back link goes. `EditThis` adds `?from=<the page you were on>` to its link;
// an editor that knows a nicer way back reads it here. Only a same-site path counts: never
// another site, a `//host` path or a backslash trick, so the link can never send anyone away.

/** `href` with `from` added as a query value (keeps any query already there). */
export function withFrom(href: string, from: string): string {
	return `${href}${href.includes('?') ? '&' : '?'}from=${encodeURIComponent(from)}`;
}

/** Only what is read from the page address (SvelteKit's page.url is a read-only URL). */
type PageUrl = Pick<URL, 'origin'> & { searchParams: { get(name: string): string | null } };

/** The `from` path in `url`, if it is a safe same-site path; else null. */
export function safeFrom(url: PageUrl): string | null {
	const from = url.searchParams.get('from');
	if (!from || !from.startsWith('/') || from.startsWith('//') || from.includes('\\')) return null;
	try {
		// A path that resolves off this origin (control characters, odd encodings) is refused too.
		return new URL(from, url.origin).origin === url.origin ? from : null;
	} catch {
		return null;
	}
}

/** The back link: to where the person came from when it is known, else the editor's list. */
export function backLink(
	url: PageUrl,
	fallback: { href: string; label: string },
	label: string
): { href: string; label: string } {
	const from = safeFrom(url);
	return from ? { href: from, label } : fallback;
}
