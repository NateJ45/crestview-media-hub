// A short opaque mark for the signed-in person, sent with their pages so the service worker
// can tell whose they are. Not an id, a name or an email.
export async function ownerMark(userId: string): Promise<string> {
	const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`sw:${userId}`));
	return [...new Uint8Array(hash).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
