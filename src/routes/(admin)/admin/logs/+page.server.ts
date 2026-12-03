import { env } from 'cloudflare:workers';
import { logsData } from '#lib/server/admin-data.js';
import { backupStatus } from '#lib/server/backup.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const [logs, backup] = await Promise.all([logsData(env.DB), backupStatus(env.DB)]);
	// The sync times come from the admin layout (`checkedAt`, `syncedAt`); the backup is the
	// same read Today's strip uses.
	return { ...logs, backup };
};
