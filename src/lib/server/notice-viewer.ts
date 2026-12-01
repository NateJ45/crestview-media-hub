// The signed-in viewer as the notification centre sees them: always from locals, never from a
// form field. The caller has already run requireCan.
import { env } from 'cloudflare:workers';
import { todayIso } from './db.js';
import { formLinks, type ForYouViewer } from './for-you.js';
import { formsInApp } from './forms.js';
import { getHubSettings } from './hub-settings.js';
import { personKey } from './person-key.js';

export async function noticeViewer(locals: App.Locals): Promise<ForYouViewer & { key: string }> {
	const settings = await getHubSettings(env.DB);
	return {
		rota: locals.rota ?? '',
		key: personKey(locals),
		roles: locals.roles,
		today: todayIso(),
		now: new Date().toISOString(),
		forms: formLinks(formsInApp(env), settings.trainingFormUrl),
		owner: locals
	};
}
