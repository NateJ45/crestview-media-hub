// The ways into the sound desk trainer: who gets the lead card, who may see any entry, the
// modes as links, the card picture and when a guide or lesson links to it. Placeholder data.
import { describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import {
	DESK_CAP,
	DESK_HREF,
	DESK_KEYWORDS,
	DESK_MODES,
	deskLeadFor,
	deskLine,
	deskPicture,
	guideLinksDesk,
	lessonLinksDesk,
	mayOpenDesk,
	mentionsDesk
} from './desk-entry';

const job = (j: string, mine: boolean) => ({ job: j, mine });

describe('deskLeadFor (who gets the lead card)', () => {
	it('leads for someone learning or trained on Sound', () => {
		expect(deskLeadFor([job('camera', true), job('sound', true)])).toBe(true);
	});
	it('stays a normal card for someone on other jobs', () => {
		expect(deskLeadFor([job('pro', true), job('sound', false)])).toBe(false);
	});
	it('stays a normal card with no jobs at all', () => {
		expect(deskLeadFor([])).toBe(false);
	});
});

describe('mayOpenDesk (the trainer page’s own capability)', () => {
	const cases: [AnyRole[], boolean][] = [
		[['volunteer'], true],
		[['coordinator'], true],
		[['admin'], true],
		[['guest', 'worship'], false],
		[['guest', 'worshipLead'], false],
		[['guest', 'viewer'], false],
		[[], false]
	];
	it.each(cases)('%j -> %s', (roles, want) => {
		expect(mayOpenDesk(roles)).toBe(want);
	});
	it('is the same guard as the page', () => {
		expect(DESK_CAP).toBe('practice.play');
	});
});

describe('the modes', () => {
	it('links only to the trainer, each mode at most once', () => {
		const hrefs = DESK_MODES.map((m) => m.href).filter((h): h is string => !!h);
		expect(new Set(hrefs).size).toBe(hrefs.length);
		for (const h of hrefs) expect(h.startsWith(DESK_HREF)).toBe(true);
	});
	it('names Rotate in 3D without a second link (it lives inside Explore)', () => {
		expect(DESK_MODES.find((m) => m.id === '3d')?.href).toBeNull();
	});
	it('promises "test yourself" only once Check yourself is a mode', () => {
		const has = DESK_MODES.some((m) => m.id === 'check');
		expect(deskLine().includes('test yourself')).toBe(has);
		expect(deskLine([...DESK_MODES, { id: 'check', label: 'x', href: null, what: '' }])).toMatch(
			/test yourself/
		);
	});
});

describe('deskPicture', () => {
	it('prefers the top-down view with its light twin', () => {
		const p = deskPicture({
			version: 'v5',
			views: ['operator-seat', 'top-down'],
			light: ['top-down']
		});
		expect(p?.dark).toBe('/my/learn/desk/img/v5/top-down.webp');
		expect(p?.light).toBe('/my/learn/desk/img/v5/top-down-light.webp');
	});
	it('falls back to the seat view, with no light twin when there is none', () => {
		const p = deskPicture({ version: 'v5', views: ['operator-seat'], light: [] });
		expect(p?.dark).toBe('/my/learn/desk/img/v5/operator-seat.webp');
		expect(p?.light).toBeNull();
	});
	it('gives null (the drawing) with no set or no usable view', () => {
		expect(deskPicture(null)).toBeNull();
		expect(deskPicture({ version: 'v5', views: ['faders'], light: [] })).toBeNull();
	});
});

describe('guide and lesson links', () => {
	it('links a Sound guide that talks about the desk', () => {
		expect(
			guideLinksDesk({ area: 'sound', jobs: [], title: 'Basics', body: 'Bring the fader up.' })
		).toBe(true);
		expect(
			guideLinksDesk({
				area: 'troubleshooting',
				jobs: ['sound'],
				title: 'Hum',
				body: 'Check the X32.'
			})
		).toBe(true);
	});
	it('leaves other guides alone', () => {
		expect(
			guideLinksDesk({ area: 'sound', jobs: [], title: 'Batteries', body: 'Swap the AAs.' })
		).toBe(false);
		expect(
			guideLinksDesk({ area: 'stream', jobs: ['stream'], title: 'Going live', body: 'The desk.' })
		).toBe(false);
	});
	it('links only Sound lessons about the desk', () => {
		expect(lessonLinksDesk('sound', 'The mixer', 'Placeholder text.')).toBe(true);
		expect(lessonLinksDesk('sound', 'Mics', 'Batteries first.')).toBe(false);
		expect(lessonLinksDesk('camera', 'The desk', 'Placeholder.')).toBe(false);
		expect(lessonLinksDesk(null, 'The desk', 'Placeholder.')).toBe(false);
	});
	it('knows the booth’s names for the desk', () => {
		for (const w of ['desk', 'X32', 'mixer', 'soundboard', 'gain'])
			expect(mentionsDesk(w)).toBe(true);
		for (const w of ['desk', 'x32', 'mixer', 'soundboard', 'eq', 'gain'])
			expect(DESK_KEYWORDS.split(' ')).toContain(w);
	});
});
