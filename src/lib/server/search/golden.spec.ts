// The golden set: what a person types in the booth, and the result that must be in the first
// three. Placeholder content (seed.testutil.ts). A change to ranking, words or indexing that
// drops one of these is a change someone in the booth would notice.
import { beforeAll, describe, expect, it } from 'vitest';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from '../d1-sqlite.testutil';
import { accessForRoom, postMessage, type ChatViewer } from '../chat';
import { saveHubSettings } from '../hub-settings';
import { runSearch } from './run';
import { addDoc, addPage, AS, seedSearch } from './seed.testutil';

let db: ReturnType<typeof memoryD1>;
beforeAll(async () => {
	db = await seedSearch();
	// A worship-team course: only the team and the worship roles may open it (courseVisibleTo).
	await addPage(db, {
		slug: 'learn/band-basics/tuning',
		title: 'Tuning before the band',
		area: 'course',
		body: 'Tune the keyboard before the band warms up.\n\n## Monitors\n\nAsk for the wedge mix.'
	});
	await addDoc(db, 'course', 'band-basics', 'Band basics', '', {
		summary: 'Getting the worship band ready.',
		level: 'Beginner',
		order: 2,
		team: 'worship',
		lessons: [{ id: 'tuning', guide: 'learn/band-basics/tuning', minutes: 5, links: [] }],
		quiz: { passMark: 80, questions: [] }
	});
	// Team chat (step 4): one message in the AV room and one in the Leaders room.
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, teamChat: true }, 'test', 'Pat');
	const say = async (who: ChatViewer, room: string, body: string) => {
		const a = await accessForRoom(db, who, room);
		if (!a.ok) throw new Error(a.reason);
		const r = await postMessage(db, who, a, body, new Date(), { adminEmails: '' });
		if (!r.ok) throw new Error(r.reason);
	};
	await say(
		{ key: 'Casey', rota: 'Casey', roles: ['volunteer', 'av:member'] },
		'team:av',
		'The spare HDMI adapter is in the blue drawer under the desk.'
	);
	await say(
		{ key: 'Robin', rota: 'Robin', roles: ['volunteer', 'coordinator'] },
		'leaders',
		'Budget for the january retreat is agreed.'
	);
});

type Who = 'v' | 'c' | 'm';
/** [what is typed, a pattern the ref or heading must match in the top 3, who asks] */
export const GOLDEN: [string, RegExp, Who?][] = [
	// symptoms
	['no sound', /^help:no-sound/],
	['I cannot hear anything', /^help:(no-sound|mic-silent)/],
	["can't hear the pastor", /^help:(no-sound|mic-silent)/],
	['the speakers are squealing', /^(help:feedback|guide:troubleshooting\/feedback)/],
	['feedback', /^(help:feedback|guide:troubleshooting\/feedback)/],
	['screen black', /^help:screens-blank/],
	['the projector screen is blank', /^help:screens-blank/],
	['slides frozen', /^help:slides-frozen/],
	['propresenter stuck', /^help:slides-frozen/],
	['stream stopped', /^help:(stream-stopped|no-sound-stream)/],
	['no sound online', /^help:no-sound-stream/],
	['camera black', /^help:camera-black/],
	['mic not working', /^help:mic-silent/],
	// guides and their sections
	['batteries', /guide:sound\/wireless-mics Batteries/],
	['lapel pack batteries', /guide:sound\/wireless-mics Batteries/],
	['pair a microphone', /guide:sound\/wireless-mics/],
	['turn on the mixer', /guide:sound\/desk-basics|checklist:traditional-sound/],
	['console power', /guide:sound\/desk-basics/],
	['choir faders', /guide:sound\/desk-basics Set the choir/],
	['add hymns to playlist', /guide:slides\/playlist Add hymns/],
	['lyrics playlist', /guide:slides\/playlist/],
	['lower third', /guide:slides\/playlist Lower thirds/],
	['start the encoder', /guide:stream\/going-live Start the encoder/],
	['livestream', /guide:stream\/going-live|help:(stream|no-sound-stream)/],
	['end broadcast', /guide:stream\/going-live End/],
	['pulpit preset', /guide:camera\/presets Pulpit/],
	['PTZ positions', /guide:camera\/presets|gear:cam001/],
	['warm up the projector', /guide:rooms\/projector/],
	['taped cables walkway', /lesson:booth-basics\/safety/],
	// typos and stems
	['batterys', /guide:sound\/wireless-mics/],
	['microfone', /sound\/wireless-mics|mic-silent|sound\/desk/],
	['encodor', /guide:stream\/going-live/],
	['projecter warm', /guide:rooms\/projector/],
	['hyms playlist', /guide:slides\/playlist/],
	// things
	['amplifier rack', /^gear:amp001/],
	['balcony camera', /^gear:cam001/],
	['signal path', /^gear-map:m1/],
	['carol rehearsal', /^news:carol-rehearsal/],
	['christmas market', /^shoot:s1/, 'm'],
	['craft fair', /^event:e1/, 'm'],
	['december meeting', /^meeting:december-team/],
	['booth basics', /^course:booth-basics|lesson:booth-basics/],
	['setting lapel mics checklist', /checklist:traditional-sound|checklist:.*sound/],
	['welcome slide', /checklist:traditional-propresenter/],
	['go live five minutes before', /checklist:traditional-stream/],
	['training', /screen:|path:/],
	// faith: the reading page and the four offices, by the names people use
	['morning prayer', /^screen:\/my\/office\?office=morning/],
	['compline', /^screen:\/my\/office\?office=compline/],
	['vespers', /^screen:\/my\/office\?office=evening/],
	['spurgeon', /^screen:\/my\/faith/],
	['catechism', /^screen:\/my\/faith/],
	// the sound desk trainer, by every name the booth uses
	['desk', /^screen:\/my\/learn\/desk/],
	['sound desk', /^screen:\/my\/learn\/desk/],
	['X32', /^screen:\/my\/learn\/desk/],
	['mixer', /^screen:\/my\/learn\/desk/],
	['soundboard', /^screen:\/my\/learn\/desk/],
	['EQ', /^screen:\/my\/learn\/desk/],
	['gain', /^screen:\/my\/learn\/desk/],
	['practise streaming', /screen:\/my\/learn\/stream/],
	['practise slides', /screen:\/my\/learn\/slides/],
	['slides trainer', /screen:\/my\/learn\/slides/],
	['stream trainer', /screen:\/my\/learn\/stream/],
	// glossary terms (the built-in placeholder list)
	['what is a DCA', /^term:dca/],
	['mute groups', /^term:mute-group/],
	// coordinators
	['balcony flickers', /^fault:f1/, 'c'],
	['enquiries', /screen:\/admin\/enquiries/, 'c'],
	['sign-ups', /screen:\/admin\/enquiries/, 'c'],
	['who signed up', /screen:\/admin\/enquiries/, 'c'],
	['draft rota', /screen:\/my\/schedule\?view=weeks&suggest=1/, 'c'],
	// team chat (step 4): a message in a room the volunteer can open
	['spare hdmi adapter', /^chat:/],
	// a setting and a job by name (#lib/search/places.ts)
	['dark mode', /^screen:\/my\/settings#look/],
	['notifications', /^screen:\/my\/settings#notifications/],
	['passkey', /^screen:\/my\/settings#phone/],
	['direct messages', /^screen:\/admin\/switches\?show=links#hs-team-chat/, 'c'],
	['camera job', /^screen:\/my\/team\/people\?team=av&open=camera/, 'c'],
	['add a person', /^screen:\/my\/team\/people\?team=av&add=1/, 'c']
];

const top3 = async (q: string, who: Who) => {
	const viewer = who === 'c' ? AS.coordinator : who === 'm' ? AS.creative : AS.volunteer;
	const r = await runSearch(db, viewer, q, { perGroup: 3 });
	return r.groups
		.flatMap((g) => g.hits)
		.slice(0, 3)
		.map((h) => `${h.ref} ${h.heading}`);
};

describe('golden set', () => {
	it('holds at least 40 queries', () => {
		expect(GOLDEN.length).toBeGreaterThanOrEqual(40);
	});

	it.each(GOLDEN)('%s', async (q, want, who = 'v') => {
		const got = await top3(q, who);
		expect(
			got.some((g) => want.test(g)),
			got.join('\n')
		).toBe(true);
	});
});

// Who must NOT find what: one case per persona off the rota. A course or checklist row
// reaches only the people who can open it.
const refsFor = async (who: keyof typeof AS, q: string) =>
	(await runSearch(db, AS[who], q, { perGroup: 20 })).groups.flatMap((g) =>
		g.hits.map((h) => h.ref)
	);

describe('which "no sound"', () => {
	// Found 2027-01-01: a first-timer five minutes before a service got the stream's card first.
	it('means the room until somebody says the stream', async () => {
		expect((await top3('no sound', 'v'))[0]).toMatch(/^help:no-sound-room /);
		expect((await top3('there is no sound', 'v'))[0]).toMatch(/^help:no-sound-room /);
		expect((await top3('no sound online', 'v'))[0]).toMatch(/^help:no-sound-stream /);
		expect((await top3('no sound on the stream', 'v'))[0]).toMatch(/^help:no-sound-stream /);
	});
});

describe('a job by its name', () => {
	const panels = async (who: keyof typeof AS, q: string) =>
		(await refsFor(who, q)).filter((r) => r.includes('/my/team/people?'));

	it('is found only by whoever leads its team, and by its new name at once', async () => {
		for (const who of ['volunteer', 'creative', 'worship', 'staff', 'editor'] as const)
			expect(await panels(who, 'camera job'), who).toEqual([]);
		await db
			.prepare(`UPDATE jobs SET name = 'Lantern', version = version + 1 WHERE key = 'camera'`)
			.run();
		expect(await panels('coordinator', 'lantern')).toEqual([
			'screen:/my/team/people?team=av&open=camera'
		]);
		await db
			.prepare(`UPDATE jobs SET name = 'Camera', version = version + 1 WHERE key = 'camera'`)
			.run();
		expect(await panels('coordinator', 'lantern')).toEqual([]);
	});
});

describe('privacy by persona', () => {
	const worshipCourse = /band-basics/;
	const checklist = /^checklist:/;

	it.each(['editor', 'staff', 'creativeOnly'] as const)(
		'%s finds no worship-team course or lesson',
		async (who) => {
			for (const q of ['tune the keyboard', 'band basics', 'wedge mix'])
				expect(
					(await refsFor(who, q)).filter((r) => worshipCourse.test(r)),
					q
				).toEqual([]);
		}
	);

	it.each(['worship', 'volunteer'] as const)('%s finds the worship-team course', async (who) => {
		expect((await refsFor(who, 'tune the keyboard')).some((r) => worshipCourse.test(r))).toBe(true);
	});

	it.each(['staff', 'worship', 'creativeOnly'] as const)(
		'%s finds no AV checklist step',
		async (who) => {
			for (const q of ['welcome slide', 'go live five minutes before'])
				expect(
					(await refsFor(who, q)).filter((r) => checklist.test(r)),
					q
				).toEqual([]);
		}
	);

	it.each(['editor', 'volunteer'] as const)('%s still finds the checklist step', async (who) => {
		expect((await refsFor(who, 'welcome slide')).some((r) => checklist.test(r))).toBe(true);
	});

	// Team chat: a message reaches only people who may open its room, in results, counts,
	// snippets and spelling (the per-room audience tokens from scopeFor).
	const chat = /^chat:/;
	it.each(['staff', 'worship', 'editor', 'creativeOnly', 'nobody'] as const)(
		'%s finds no chat message, in results, counts or snippets',
		async (who) => {
			const r = await runSearch(db, AS[who], 'spare hdmi adapter', { perGroup: 20 });
			expect(r.groups.flatMap((g) => g.hits).filter((h) => chat.test(h.ref))).toEqual([]);
			expect(r.groups.some((g) => g.kind === 'chat')).toBe(false);
			expect(JSON.stringify(r)).not.toContain('blue drawer');
		}
	);

	it('keeps the Leaders room from a volunteer, even by a misspelling', async () => {
		const v = await runSearch(db, AS.volunteer, 'january retreat', { perGroup: 20 });
		expect(v.groups.some((g) => g.kind === 'chat')).toBe(false);
		expect(JSON.stringify(v)).not.toContain('Budget');
		const typo = await runSearch(db, AS.volunteer, 'retreet', { perGroup: 20 });
		expect(typo.corrected ?? '').not.toContain('retreat');
		const c = await runSearch(db, AS.coordinator, 'january retreat', { perGroup: 20 });
		expect(c.groups.find((g) => g.kind === 'chat')?.count).toBe(1);
	});

	it('drops every chat message once team chat is off', async () => {
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, teamChat: false }, 'test', 'Pat');
		try {
			const r = await runSearch(db, AS.coordinator, 'spare hdmi adapter', { perGroup: 20 });
			expect(r.groups.some((g) => g.kind === 'chat')).toBe(false);
		} finally {
			await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, teamChat: true }, 'test', 'Pat');
		}
	});
});
