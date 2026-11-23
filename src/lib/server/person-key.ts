// The key that app-owned "my own" rows (course progress, the news cursor) use for the person
// signed in. People on the rota are keyed by their rota name, as everywhere else. Someone who
// signed in only because of a grant (role `guest`: church staff, the worship team) is keyed by
// their sign-in id instead: their name is only what an admin typed, so it could equal a Roster
// person's name and must never share that person's progress.
export function personKey(locals: {
	role: string | null;
	rota: string | null;
	user: { id: string } | null;
}): string {
	if (locals.role === 'guest') return `guest:${locals.user?.id ?? ''}`;
	return locals.rota ?? '';
}
