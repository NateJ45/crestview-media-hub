// The script's email-choices lookup: signed, read only, and it knows who stopped.
import { describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil.js';
import { handleMailPrefs } from './mail-prefs-api.js';
import { setStopped, verifyStopToken } from './mail-optout.js';
import { sign } from './sheet.js';

const env = (db: D1Database) => ({
	DB: db,
	SHEET_SECRET: 'sheet-secret',
	LINK_SECRET: 'link-secret',
	PUBLIC_ORIGIN: 'https://example.org'
});
const post = (body: unknown) =>
	new Request('https://example.org/api/mail-prefs', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});

describe('POST /api/mail-prefs', () => {
	it('refuses a bad signature', async () => {
		const db = memoryD1();
		const body = await sign('wrong', JSON.stringify({ setting: 'week', people: ['Sam'] }));
		expect((await handleMailPrefs(env(db), post(body))).status).toBe(401);
	});

	it('says who stopped and gives each their own signed link', async () => {
		const db = memoryD1();
		await setStopped(db, 'Pat', 'week', true);
		const body = await sign(
			'sheet-secret',
			JSON.stringify({ setting: 'week', people: ['Sam', 'Pat'] })
		);
		const out = (await (await handleMailPrefs(env(db), post(body))).json()) as {
			settings: string;
			people: { stopped: boolean; stop: string }[];
		};
		expect(out.settings).toBe('https://example.org/my/settings');
		expect(out.people.map((p) => p.stopped)).toEqual([false, true]);
		const token = out.people[0].stop.split('/go/stop/')[1];
		expect(await verifyStopToken('link-secret', token)).toEqual({ person: 'sam', kind: 'week' });
	});
});
