// The shared start of the three /push endpoints: signed in, allowed notifications, and a
// small JSON body. The person always comes from `locals`, never from the body.
import { error } from '@sveltejs/kit';
import { requireCan } from './guards.js';
import { personKey } from './person-key.js';

export async function pushCall(
	locals: App.Locals,
	request: Request,
	url: URL
): Promise<{ person: string; userId: string; body: Record<string, unknown> }> {
	requireCan(locals, 'notices.read', url);
	if (!request.headers.get('content-type')?.startsWith('application/json'))
		error(415, 'Send JSON.');
	const text = await request.text();
	if (text.length > 4000) error(413, 'Too large.');
	let body: unknown = null;
	try {
		body = JSON.parse(text);
	} catch {
		// Refused below.
	}
	if (!body || typeof body !== 'object') error(400, 'Send a JSON object.');
	return {
		person: personKey(locals),
		userId: locals.user!.id,
		body: body as Record<string, unknown>
	};
}
