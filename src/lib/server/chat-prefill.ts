// Message shortcuts that fill the target form (build E, docs/REFERENCE.md "Build E"). The link
// carries only `?msg=<id>`; the page's load asks here for the words, which `messageWords` reads
// through the message's room door (so a person only ever gets words they could read in chat, and
// never from a private room). The form that opens is the existing one, and its own action still
// checks capability and cleans every field on the server, exactly as if the words were typed.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { messageWords } from './chat-hub.js';
import { viewerOf } from './chat.js';

/** The words behind `?msg=`, or '' (no id, no chat for this person, a private room, gone). */
export async function prefillFor(locals: App.Locals, url: URL): Promise<string> {
	const id = url.searchParams.get('msg');
	if (!id || !locals.role || !can(locals.roles, 'chat.read')) return '';
	try {
		return await messageWords(env.DB, viewerOf(locals), id);
	} catch {
		return '';
	}
}
