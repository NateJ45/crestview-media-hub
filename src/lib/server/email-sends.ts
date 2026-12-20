// The counts-only email_sends rows (/admin/emails?view=history and Switches): what each hub send
// built, never who it went to.
import type { EmailKind } from '#lib/email-templates.js';

export interface SendRow {
	id: number;
	kind: EmailKind;
	purpose: 'preview' | 'send';
	people: number;
	built: number;
	subject: string;
	at: string;
}

/** Newest first, for /admin/emails?view=history. */
export async function listSends(db: D1Database, limit = 200): Promise<SendRow[]> {
	const { results } = await db
		.prepare(
			`SELECT id, kind, purpose, people, built, subject, at FROM email_sends ORDER BY at DESC, id DESC LIMIT ?`
		)
		.bind(limit)
		.all<SendRow>();
	return results;
}
