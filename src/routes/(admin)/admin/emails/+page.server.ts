import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadEmailPreview } from '#lib/server/email-preview-data.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

// The admin layout guards this page (coordinators only) before this load runs. Previews only:
// nothing here sends an email.
export const load: PageServerLoad = async ({ url, locals, depends }) => {
	requireCan(locals, 'emails.edit', url);
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	return loadEmailPreview(env.DB, env, {
		viewerRota: locals.rota,
		person: url.searchParams.get('person'),
		kind: url.searchParams.get('email'),
		today: todayIso(),
		url
	});
};
