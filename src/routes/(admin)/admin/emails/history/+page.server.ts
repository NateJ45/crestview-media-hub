// Send history: one row each time the hub sends a counted email (the Friday reminder today;
// email_sends, counts only, never who).
import { env } from 'cloudflare:workers';
import { EMAIL_LABELS } from '#lib/email-templates.js';
import { listSends } from '#lib/server/email-sends.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'emails.edit', url);
	const rows = await listSends(env.DB);
	return {
		rows: rows.map((r) => ({ ...r, label: EMAIL_LABELS[r.kind] ?? r.kind })),
		sent: rows.filter((r) => r.purpose === 'send').length
	};
};
