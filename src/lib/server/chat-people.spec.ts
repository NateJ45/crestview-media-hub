// Chat's people come from the team directory and nowhere else (chat-people.ts): a leader's hide,
// a picture that may not be shown and the young-person rules reach chat exactly as they reach
// /my/team. Faces and card words only for a viewer with team.directory. Placeholder names (the
// fixture rota) only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { EMPTY_TEXT } from '#lib/profiles.js';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { fakeJpeg, fakeWebp, memoryBucket } from './avatar.testutil';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { chatPeople, dmCandidates, forgetChatPeople, resolvePid } from './chat-people';
import { saveHubSettings } from './hub-settings';
import { markMinor, saveConsent } from './minors';
import { savePhoto, saveText, setHidden } from './profiles';

let db: ReturnType<typeof memoryD1>;
const SALT = 'test-salt-for-chat-people';
const team = { key: 'Sam', roles: ['volunteer', 'av:member'] as const };
const outsider = { key: 'guest:1', roles: ['guest'] as const };

const photo = () => ({
	big: { mime: 'image/webp', bytes: fakeWebp(256) },
	small: { mime: 'image/jpeg', bytes: fakeJpeg(96) }
});

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Pat');
}

const people = async (viewer: { roles: readonly string[] } = team) => {
	forgetChatPeople();
	return chatPeople(db, viewer as Parameters<typeof chatPeople>[1], SALT);
};

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	await settings({ teamChat: true, chatDirect: true });
	forgetChatPeople();
});

describe('people in chat', () => {
	it('gives opaque ids and first name with last initial, never a surname', async () => {
		const pat = (await people()).get('Pat');
		expect(pat?.pid).toMatch(/^[0-9a-f]{20}$/);
		expect(pat?.name).toBe('Pat E.');
		const all = await people();
		expect(resolvePid(all, pat?.pid)).toBe('Pat');
		expect(resolvePid(all, 'not-an-id')).toBeNull();
	});

	it('draws faces and card words for team.directory only, with a link to the directory', async () => {
		const { bucket } = memoryBucket();
		const a = await savePhoto(db, bucket, 'Pat', photo());
		if (!a.ok) throw new Error(a.problem);
		const seen = (await people()).get('Pat');
		expect(seen?.face).toEqual({ kind: 'photo', id: a.id });
		expect(seen?.card?.href).toBe('/my/team/people?who=Pat');
		const plain = (await people(outsider)).get('Pat');
		expect(plain?.face).toBeNull();
		expect(plain?.card).toBeNull();
	});

	it('never carries a hidden picture or hidden words into chat', async () => {
		const { bucket } = memoryBucket();
		const a = await savePhoto(db, bucket, 'Pat', photo());
		if (!a.ok) throw new Error(a.problem);
		await saveText(db, 'Pat', { ...EMPTY_TEXT, bio: 'Hidden words here' });
		await setHidden(db, 'Sam', 'Pat', 'picture', true);
		await setHidden(db, 'Sam', 'Pat', 'text', true);
		const pat = (await people()).get('Pat');
		expect(pat?.face ?? null).toBeNull();
		expect(pat?.card?.bio).toBe('');
		expect(JSON.stringify([...(await people()).values()])).not.toContain('Hidden words here');
	});

	it('never shows a young person’s photo without consent, and no contact the directory hides', async () => {
		await settings({ teamChat: true, chatDirect: true, chatMinors: true });
		const { bucket } = memoryBucket();
		const a = await savePhoto(db, bucket, 'Sam', photo());
		if (!a.ok) throw new Error(a.problem);
		await markMinor(db, 'Sam', '2031-04', 'Pat');
		// As on /my/team: the photo shows until "team area" is answered no.
		expect((await people()).get('Sam')?.face?.kind).toBe('photo');
		const no = { team: 'no', website: '', social: '', sharing: '' };
		expect((await saveConsent(db, 'Sam', no, 'Pat')).ok).toBe(true);
		const sam = (await people()).get('Sam');
		expect(sam?.face?.kind === 'photo').toBe(false);
		expect(JSON.stringify([...(await people()).values()])).not.toMatch(/@example\.com/);
	});

	it('leaves a young person out while chatMinors is off, and out of New message always', async () => {
		await markMinor(db, 'Sam', '2031-04', 'Pat');
		expect((await people()).has('Sam')).toBe(false);
		await settings({ teamChat: true, chatDirect: true, chatMinors: true });
		expect((await people()).has('Sam')).toBe(true);
		forgetChatPeople();
		const offered = await dmCandidates(db, { key: 'Pat', roles: ['volunteer'] }, SALT);
		const sam = (await people()).get('Sam');
		expect(offered.some((p) => p.pid === sam?.pid)).toBe(false);
		// Never the viewer themselves.
		const pat = (await people()).get('Pat');
		expect(offered.some((p) => p.pid === pat?.pid)).toBe(false);
	});
});
