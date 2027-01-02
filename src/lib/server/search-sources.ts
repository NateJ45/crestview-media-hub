// What the hub search (Ctrl+K) can find, for the person asking. GET /search.json builds the
// list on request from the live tables, so nothing goes stale and no publish path has to
// remember to update an index. Each source names the capability it needs; a source the
// viewer lacks is never even read. docs/REFERENCE.md "Search" has the list.
//
// Adding a kind (announcements, say): write a source below (or in your own module) and add
// it to SOURCES. Never put an email, phone number or away date in an item.
import { catalog, serviceName, jobName } from '#lib/catalog.js';
import { can, type AnyRole, type Capability } from '#lib/capabilities.js';
import { MOVED_SCREENS } from '#lib/moved-screens.js';
import { adminPages } from '../../routes/(admin)/admin/nav.js';
import { defaultPage, PAGE_INFO } from '#lib/content/pages/index.js';
import { guideLength } from '#lib/content/learn.js';
import { getTrainingLinks } from './training-links.js';
import { validatePageMeta } from '#lib/blocks/validate.js';
import { checklistSlug } from '#lib/checklists.js';
import { JOBS, jobsOf, NAV_SECTIONS, teamWorkspace } from '#lib/team.js';
import { getHubSettings } from './hub-settings.js';
import { TRAINERS, mayOpenTrainers } from '#lib/trainers.js';
import { areaLabel } from '#lib/wiki/types.js';
import { addDays, comingSunday, dateWords, shortDay } from '#lib/search/dates.js';
import { jobPlace, MY_SETTINGS, SWITCH_PLACES, type Place } from '#lib/search/places.js';
import { TEAM_LABELS } from '#lib/teams.js';
import type { SearchIndex, SearchItem, SearchNow } from '#lib/search/types.js';
import { voiceOn } from './search/voice.js';
import { NOT_NEEDED, isCreativeSlot } from '#lib/rota-types.js';
import { allSlots } from '#lib/slots.js';
import { serviceWords } from '#lib/admin-info.js';
import { serviceDayFor } from '#lib/service-day.js';
import {
	getMeta,
	listChecklists,
	listPeople,
	listTraining,
	openSlots,
	servicesInRange,
	sundaysFor
} from './db.js';
import { confirmationsFor, isConfirmed } from './confirmations.js';
import { loadDirectory } from './profiles.js';
import { marksTeams } from './person-edit.js';
import { publishedPage } from './public-pages.js';
import { searchEntriesFor } from './wiki.js';
import { courseVisibleTo, liveCourses } from './courses.js';
import { newsFor, readerFor } from './announcements.js';
import { listShoots } from './shoots.js';
import { KIND_WORDS, spotsWords } from '#lib/shoots.js';
import { shotListWords } from '#lib/shot-list.js';
import { parseWiki, plainText } from '#lib/editor/index.js';
import { loadPanicDeck } from './panic-cards.js';
import { listGear } from './gear.js';
import { gearHref, GEAR_KIND_WORDS, jobWords } from '#lib/gear.js';
import { libraryForSearch, seesPrivate } from './library.js';
import { datedWords, libraryHref, LIBRARY_KIND_WORDS, LIBRARY_STATUS_WORDS } from '#lib/library.js';
import { scheduleWeek } from '#lib/schedule-link.js';
import { serviceOn, jobWordsOn } from '#lib/service-words.js';

export interface SearchViewer {
	roles: readonly AnyRole[];
	/** Rota name; null for church staff and editors off the rota. */
	rota: string | null;
	today: string;
	/** The clock, for "the service day that matters now" (tests pass one); default now. */
	now?: Date;
}

export interface SearchSource {
	name: string;
	/** Who may see this kind at all. */
	cap: Capability;
	load: (db: D1Database, viewer: SearchViewer) => Promise<SearchItem[]>;
}

/** Sundays and people shown ahead, the same window as the Schedule. */
const WEEKS = 8;

const guidesSource: SearchSource = {
	name: 'guides',
	cap: 'guides.read',
	async load(db, viewer) {
		// Lessons only of live courses this person may open, as on the lesson page itself.
		const courses = (await liveCourses(db)).filter((c) => courseVisibleTo(viewer.roles, c));
		const openLessons = new Set(courses.flatMap((c) => c.meta.lessons.map((l) => l.guide)));
		const entries = await searchEntriesFor(db, { openLessons });
		return entries.map((e) => ({
			kind: e.area === 'troubleshooting' ? 'fix' : 'guide',
			key: `guide:${e.slug}`,
			href: `/wiki/${e.slug}${e.anchor ? `#${e.anchor}` : ''}`,
			title: e.title,
			heading: e.heading,
			where: e.heading ? `in ${e.title}` : areaLabel(e.area),
			text: e.text,
			keywords: e.symptoms
		}));
	}
};

const checklistsSource: SearchSource = {
	name: 'checklists',
	cap: 'guides.read',
	async load(db, viewer) {
		const editor = can(viewer.roles, 'checklists.edit');
		const ticks = can(viewer.roles, 'checklists.use');
		// AV only: the people who tick the lists or edit them (as in the index, indexers.ts).
		if (!editor && !ticks) return [];
		const lists = await listChecklists(db);
		return lists
			.filter((c) => c.steps.length > 0)
			.map((c) => ({
				kind: 'checklist' as const,
				key: `checklist:${c.service}|${c.role}`,
				// Volunteers open their own next checklist; editors the one they asked for.
				href: editor ? `/admin/checklists/${checklistSlug(c.service, c.role)}` : '/my/checklist',
				title: `${serviceName(c.service)} ${jobName(c.role)} checklist`,
				where: `${c.steps.length} steps${c.minutes ? `, start ${c.minutes} minutes before` : ''}`,
				text: c.steps.join('. '),
				keywords: [c.role, jobName(c.role), c.service, serviceName(c.service)]
			}));
	}
};

/**
 * Creative team shoots still ahead and open or already the viewer's: title, day, kind, place
 * and the shot list. No names of who holds a spot. Coordinators also get "Post a shoot".
 */
const shootsSource: SearchSource = {
	name: 'shoots',
	cap: 'shoots.read',
	async load(db, viewer) {
		const shoots = await listShoots(db);
		const items: SearchItem[] = shoots
			.filter((s) => s.status === 'open' && s.date >= viewer.today)
			.map((s) => ({
				kind: 'shoot' as const,
				key: `shoot:${s.id}`,
				href: '/my/shoots',
				title: s.title,
				where: `${shortDay(s.date)}, ${KIND_WORDS[s.kind]}${s.place ? `, ${s.place}` : ''}`,
				text: `${spotsWords(s)}. ${shotListWords(s.brief).join('. ')}`.slice(0, 1000),
				keywords: ['shoot', 'photo', 'video', 'creative']
			}));
		if (can(viewer.roles, 'shoots.manage'))
			items.push({
				kind: 'action',
				key: 'action:post-shoot',
				href: '/my/shoots?new=1',
				title: 'Post a shoot',
				where: 'For the Creative team',
				text: 'Add a photo or video shoot with a shot list.',
				keywords: ['shoot', 'photo', 'video', 'creative', 'new']
			});
		return items;
	}
};

/** Team news the viewer may read (the same audience rule as /my/news), and "Write team news". */
const newsSource: SearchSource = {
	name: 'news',
	cap: 'team.enter',
	async load(db, viewer) {
		const reader = await readerFor(db, viewer.rota, viewer.roles, viewer.today);
		const items: SearchItem[] = (await newsFor(db, reader, null, viewer.today)).map((n) => ({
			kind: 'news' as const,
			key: `news:${n.slug}`,
			href: `/my/news/${n.slug}`,
			title: n.title,
			where: shortDay(n.publishedAt.slice(0, 10)),
			text: plainText(parseWiki(n.body)).slice(0, 1000)
		}));
		if (can(viewer.roles, 'news.edit'))
			items.push({
				kind: 'action',
				key: 'action:new-announcement',
				href: '/my/news?manage=1',
				title: 'Write team news',
				where: 'Shows on My Schedule',
				text: 'Post a short update for the team.',
				keywords: ['announcement', 'news', 'update', 'notice']
			});
		return items;
	}
};

/**
 * Worship news for people with no Sundays (the worship team off the rota): the items they may
 * read, linked at /worship-team/news, and "Write worship news" for the worship leader. People with
 * Sundays get their news, worship items included, from the news source above.
 */
const worshipNewsSource: SearchSource = {
	name: 'worship-news',
	cap: 'worship.enter',
	async load(db, viewer) {
		if (can(viewer.roles, 'team.enter')) return [];
		const reader = await readerFor(db, viewer.rota, viewer.roles, viewer.today);
		const items: SearchItem[] = (await newsFor(db, reader, null, viewer.today)).map((n) => ({
			kind: 'news' as const,
			key: `news:${n.slug}`,
			href: `/worship-team/news#${n.slug}`,
			title: n.title,
			where: shortDay(n.publishedAt.slice(0, 10)),
			text: plainText(parseWiki(n.body)).slice(0, 1000)
		}));
		if (can(viewer.roles, 'team.news', 'worship'))
			items.push({
				kind: 'action',
				key: 'action:new-worship-news',
				href: '/worship-team/news?manage=1',
				title: 'Write worship news',
				where: 'Shows to the worship team',
				text: 'Post a short update for the worship team.',
				keywords: ['announcement', 'news', 'update', 'worship']
			});
		return items;
	}
};

/** Every word a page shows: strings in its blocks, minus addresses, ids and photo refs. */
export function pageText(value: unknown, out: string[] = []): string[] {
	if (typeof value === 'string') {
		const s = value.trim();
		if (s && !/^(\/|#|https?:|mailto:|media:)/.test(s) && !/^[a-z0-9-]+$/.test(s))
			out.push(
				s
					.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
					.replace(/\{[a-zA-Z]+\}/g, '')
					.replace(/[*_`]/g, '')
			);
	} else if (Array.isArray(value)) {
		for (const v of value) pageText(v, out);
	} else if (value && typeof value === 'object') {
		for (const [k, v] of Object.entries(value)) {
			if (k === 'type' || k === 'id' || k === 'photo' || k === 'image' || k === 'href') continue;
			pageText(v, out);
		}
	}
	return out;
}

const pagesSource: SearchSource = {
	name: 'pages',
	cap: 'guides.read',
	async load(db, viewer) {
		const editor = can(viewer.roles, 'pages.edit');
		return Promise.all(
			PAGE_INFO.map(async (p) => {
				let meta = defaultPage(p.slug);
				try {
					const live = await publishedPage(db, p.slug);
					const checked = live ? validatePageMeta(live.meta) : null;
					if (checked?.ok) meta = checked.meta;
				} catch {
					// The code default stands in, as on the page itself.
				}
				return {
					kind: 'page' as const,
					key: `page:${p.slug}`,
					href: p.path,
					title: p.label,
					where: editor ? `Public page, edit at /admin/pages/${p.slug}` : 'Public page',
					text: [meta.seo.description, ...pageText(meta.blocks)].join(' ').slice(0, 4000),
					keywords: [meta.seo.title]
				};
			})
		);
	}
};

const videosSource: SearchSource = {
	name: 'videos',
	cap: 'guides.read',
	async load(db) {
		return (await getTrainingLinks(db)).guides.map((g) => ({
			kind: 'video' as const,
			key: `video:${g.href}`,
			href: g.href,
			title: g.title,
			where: [g.source, g.kind, guideLength(g.minutes)].filter(Boolean).join(', '),
			text: g.blurb,
			keywords: g.jobs.filter((j) => j !== 'general')
		}));
	}
};

/** Coordinators: every row in the next eight weeks, with who is on each job. */
const sundaysSource: SearchSource = {
	name: 'sundays',
	cap: 'rota.read',
	async load(db, viewer) {
		const rows = await servicesInRange(db, viewer.today, addDays(viewer.today, WEEKS * 7 - 1));
		return rows.map((s) => {
			const seats = allSlots(s.slots, s.date);
			const who = seats
				.filter((k) => s.slots[k] && s.slots[k] !== NOT_NEEDED)
				.map((k) => `${jobWordsOn(k, s)}: ${s.slots[k]}`);
			// An empty Photo or Video is nobody doing it, not an open job.
			const open = seats.filter((k) => !isCreativeSlot(k) && !s.slots[k]).length;
			return {
				kind: 'sunday' as const,
				key: `sunday:${s.id}`,
				href: scheduleWeek(s.date),
				title: s.special && s.note ? `${shortDay(s.date)}, ${s.note}` : shortDay(s.date),
				where: open ? `${open} job${open === 1 ? '' : 's'} open` : 'Every job filled',
				text: who.join('. '),
				keywords: [...dateWords(s.date), s.note].filter(Boolean),
				date: s.date
			};
		});
	}
};

/** Volunteers: their own coming Sundays only (never the whole rota). */
const mySundaysSource: SearchSource = {
	name: 'my-sundays',
	cap: 'team.enter',
	async load(db, viewer) {
		if (!viewer.rota || can(viewer.roles, 'rota.read')) return [];
		const mine = await sundaysFor(db, viewer.rota, viewer.today, 12);
		return mine.map((m) => {
			const jobs = jobsOf(m.service, viewer.rota!);
			return {
				kind: 'sunday' as const,
				key: `sunday:${m.service.id}`,
				href:
					jobs.length && !m.away ? `/my/checklist?id=${encodeURIComponent(m.service.id)}` : '/my',
				title: shortDay(m.service.date),
				where: m.away
					? 'You are away'
					: jobs.length
						? `You: ${jobs.map((j) => `${jobName(j.role)}, ${serviceOn(j.service, m.service)}`).join(' and ')}`
						: m.standby
							? 'You are standing by'
							: 'You are learning',
				text: m.service.special ? m.service.note : '',
				keywords: dateWords(m.service.date),
				date: m.service.date
			};
		});
	}
};

/** Coordinators: one row per person, jobs as keywords. Never contact details. */
const peopleSource: SearchSource = {
	name: 'people',
	cap: 'rota.read',
	async load(db) {
		const [people, training] = await Promise.all([listPeople(db), listTraining(db)]);
		return people.map((p) => {
			const t = training.find((x) => x.name === p.full || x.name === p.rota);
			const jobs = t
				? (
						[
							['Camera', t.camera],
							['Sound', t.sound],
							['ProPresenter', t.pro],
							['Stream', t.stream]
						] as const
					)
						.filter(([, v]) => /^(trained|training)$/i.test(v.trim()))
						.map(([j, v]) => (/^trained$/i.test(v.trim()) ? j : `${j} (learning)`))
				: [];
			return {
				kind: 'person' as const,
				key: `person:${p.rota}`,
				href: `/admin/people/${encodeURIComponent(p.rota)}`,
				title: p.rota,
				where: [p.status, jobs.join(', ')].filter(Boolean).join(', '),
				text: p.full && p.full !== p.rota ? p.full : '',
				keywords: [p.full, ...jobs]
			};
		});
	}
};

/**
 * The team directory: one row per person, to their profile. Name, role and jobs only: never an
 * email, a phone number or anything they typed in free text (which could hold either).
 */
const teamSource: SearchSource = {
	name: 'team',
	cap: 'team.directory',
	async load(db) {
		const people = await loadDirectory(db, { person: '', moderate: false });
		return people.map((p) => {
			const jobs = p.jobs.map((j) => (j.level === 'trained' ? j.label : `${j.label} (learning)`));
			return {
				kind: 'person' as const,
				key: `member:${p.rota}`,
				href: `/my/team/people?who=${encodeURIComponent(p.rota)}`,
				title: p.name,
				where: ['People', ...p.tags, jobs.join(', ')].filter(Boolean).join(', '),
				text: p.name !== p.rota ? p.rota : '',
				keywords: [p.rota, ...p.tags, ...p.jobs.map((j) => j.label), 'who is who', 'profile']
			};
		});
	}
};

/** The hub's own screens: the team pages and every admin page this person may open. */
const screensSource: SearchSource = {
	name: 'screens',
	cap: 'guides.read',
	async load(db, viewer) {
		const out: SearchItem[] = [];
		// Chat screens (team chat) are named only while the teamChat setting is on.
		const chatOn = (await getHubSettings(db)).teamChat;
		if (can(viewer.roles, 'team.enter')) {
			// Every sidebar place, named by its area. The Academy home, Shoots, Gear and the help door
			// are written out below with their own words.
			for (const t of teamWorkspace) {
				if (['/my/learn', '/my/shoots', '/my/gear', '/my/help'].includes(t.href)) continue;
				if (t.cap && !can(viewer.roles, t.cap)) continue;
				if (t.anyCap && !t.anyCap.some((c) => can(viewer.roles, c))) continue;
				if (t.chat && !chatOn) continue;
				out.push({
					kind: 'screen',
					key: `screen:${t.href}`,
					href: t.href,
					title: t.label,
					where: NAV_SECTIONS.find((x) => x.id === t.section)!.label,
					text: ''
				});
			}
			out.push({
				kind: 'screen',
				key: 'screen:/my/checklist',
				href: '/my/checklist',
				title: 'Checklist',
				where: 'Schedule and Academy',
				text: 'Your steps for your next Sunday.',
				keywords: ['steps', 'tick', 'setup']
			});
			if (can(viewer.roles, 'shoots.read'))
				out.push({
					kind: 'screen',
					key: 'screen:/my/shoots',
					href: '/my/shoots',
					title: 'Shoots',
					where: 'Team',
					text: 'Photo and video shoots: take a spot, see the shot list, say you uploaded.',
					keywords: ['photo', 'video', 'creative', 'shoot', 'claim']
				});
			out.push(
				{
					kind: 'screen',
					key: 'screen:/my/learn',
					href: '/my/learn',
					title: 'Academy',
					where: 'Learning',
					text: 'Courses, job paths, guides, checklists and fixes in one place.',
					keywords: ['training', 'learning', 'learn', 'academy', 'tutorials']
				},
				{
					kind: 'screen',
					key: 'screen:/my/learn/library',
					href: '/my/learn/library',
					title: 'Library',
					where: 'Academy',
					text: 'Courses, guides, practice and Churchfront videos in one list.',
					keywords: ['training', 'learning', 'course', 'quiz', 'lessons', 'library', 'practice']
				},
				{
					kind: 'screen',
					key: 'screen:/my/learn/paths',
					href: '/my/learn/paths',
					title: 'Learn a job',
					where: 'Academy',
					text: 'Your learning path: videos, guides and the Sundays alongside someone.',
					keywords: ['training', 'learning', 'path']
				},
				{
					kind: 'screen',
					key: 'screen:/my/learn/library?kind=churchfront',
					href: '/my/learn/library?kind=churchfront',
					title: 'Churchfront',
					where: 'Academy',
					text: 'Our video training library: how to join and use it.',
					keywords: ['churchfront', 'videos', 'invite', 'training']
				}
			);
			// The three trainers: Academy pages with no tab, found by any name for their screen.
			if (mayOpenTrainers(viewer.roles))
				for (const t of TRAINERS)
					out.push({
						kind: 'screen',
						key: `screen:${t.href}`,
						href: t.href,
						title: `${t.title} trainer`,
						where: 'Academy',
						text: t.line,
						keywords: t.keywords.split(' ')
					});
		}
		// The Worship workspace. Someone with no Sundays also gets Courses and Churchfront, the
		// two team pages that are open to the worship roles.
		if (can(viewer.roles, 'worship.enter')) {
			out.push(
				{
					kind: 'screen',
					key: 'screen:/worship-team',
					href: '/worship-team',
					title: 'Worship overview',
					where: 'Worship',
					text: 'The service page: who is on the booth for each service, the order and the worship documents.',
					keywords: ['worship', 'band', 'sunday', 'booth']
				},
				{
					kind: 'screen',
					key: 'screen:/worship-team/news',
					href: '/worship-team/news',
					title: 'Worship news',
					where: 'Worship',
					text: 'Short updates for the worship team.',
					keywords: ['worship', 'news', 'updates']
				}
			);
			if (!can(viewer.roles, 'team.enter'))
				out.push(
					{
						kind: 'screen',
						key: 'screen:/my/learn',
						href: '/my/learn',
						title: 'Academy',
						where: 'Learning',
						text: 'Courses, guides and fixes for the band and the booth.',
						keywords: ['training', 'learning', 'learn', 'academy']
					},
					{
						kind: 'screen',
						key: 'screen:/my/learn/library',
						href: '/my/learn/library',
						title: 'Library',
						where: 'Academy',
						text: 'Courses and guides for the band and booth in one list.',
						keywords: ['training', 'learning', 'course', 'quiz', 'lessons', 'library']
					},
					{
						kind: 'screen',
						key: 'screen:/my/learn/library?kind=churchfront',
						href: '/my/learn/library?kind=churchfront',
						title: 'Churchfront',
						where: 'Academy',
						text: 'Our video training library: how to join and use it.',
						keywords: ['churchfront', 'videos', 'invite', 'training']
					}
				);
		}
		out.push({
			kind: 'screen',
			key: 'screen:/wiki',
			href: '/wiki',
			title: 'Guides',
			where: 'Academy',
			text: '',
			keywords: ['wiki', 'help', 'how to']
		});
		for (const p of adminPages) {
			// A moved list is found at its new place, below; only its one-item editor is still here.
			if (p.moved && !p.moved.listHere) continue;
			if (!can(viewer.roles, p.cap)) continue;
			out.push({
				kind: 'screen',
				key: `screen:${p.href}`,
				href: p.href,
				title: p.label,
				where: 'Leaders area',
				text: p.lede,
				keywords: [p.title]
			});
		}
		for (const p of MOVED_SCREENS)
			if (can(viewer.roles, p.cap, p.team) && (p.needs !== 'chat' || chatOn))
				out.push({
					kind: 'screen',
					key: `screen:${p.href}`,
					href: p.href,
					title: p.label,
					where: 'For leaders',
					text: p.lede,
					keywords: p.keywords.split(' ')
				});
		return out;
	}
};

/**
 * A job and a setting by its own name (#lib/search/places.ts). A job is its panel on People, so it is
 * there only for whoever leads its team (`marksTeams`, as the panel itself asks).
 */
const placesSource: SearchSource = {
	name: 'places',
	cap: 'guides.read',
	async load(_db, viewer) {
		const item = (p: Place): SearchItem => ({
			kind: 'screen',
			key: `screen:${p.href}`,
			href: p.href,
			title: p.title,
			where: p.where,
			text: p.text,
			keywords: p.words.split(' ')
		});
		const led = marksTeams(viewer.roles);
		return [
			...catalog()
				.jobs.filter((j) => !j.retired && led.includes(j.team))
				.map(jobPlace),
			...[...MY_SETTINGS, ...SWITCH_PLACES].filter((p) => can(viewer.roles, p.cap))
		].map(item);
	}
};

/** Things to do, shown with nothing typed and found by their words. */
const actionsSource: SearchSource = {
	name: 'actions',
	cap: 'guides.read',
	async load(db, viewer) {
		const sunday = comingSunday(viewer.today);
		const out: SearchItem[] = [];
		if (can(viewer.roles, 'rota.read'))
			out.push(
				{
					kind: 'action',
					key: 'action:schedule',
					href: scheduleWeek(sunday),
					title: "Open this Sunday's schedule",
					where: shortDay(sunday),
					text: '',
					keywords: ['schedule', 'rota', 'this sunday']
				},
				{
					kind: 'action',
					key: 'action:gaps',
					href: '/admin',
					title: 'Find cover for an open job',
					where: 'Leader overview',
					text: 'Gaps in the next eight weeks and who could fill them.',
					keywords: ['gap', 'cover', 'replacement', 'open']
				}
			);
		// The two forms on People, open as it lands, for the first team this person leads.
		const [team] = marksTeams(viewer.roles);
		if (team) {
			const where = `People, ${TEAM_LABELS[team] ?? team}`;
			const people = `/my/team/people?team=${encodeURIComponent(team)}`;
			out.push(
				{
					kind: 'action',
					key: 'action:add-person',
					href: `${people}&add=1`,
					title: 'Add a person',
					where,
					text: '',
					keywords: ['add', 'new', 'person', 'volunteer', 'people', 'team']
				},
				{
					kind: 'action',
					key: 'action:add-job',
					href: `${people}&newjob=1`,
					title: 'Add a job',
					where,
					text: '',
					keywords: ['add', 'new', 'job', 'role', 'position']
				}
			);
		}
		if (can(viewer.roles, 'team.enter'))
			out.push(
				{
					kind: 'action',
					key: 'action:my-checklist',
					href: '/my/checklist',
					title: 'Open my checklist',
					where: 'Your next Sunday',
					text: '',
					keywords: ['checklist', 'steps']
				},
				{
					kind: 'action',
					key: 'action:this-sunday',
					href: '/my/schedule/next',
					title: 'See who is on this Sunday',
					where: shortDay(sunday),
					text: '',
					keywords: ['team', 'this sunday', 'who']
				}
			);
		if (can(viewer.roles, 'gear.read'))
			out.push({
				kind: 'action',
				key: 'action:problem',
				href: '/my/help',
				title: 'Report a problem with the gear',
				where: 'Tells the leaders',
				text: 'Something broke or did not work on Sunday.',
				keywords: ['problem', 'broken', 'fault', 'report']
			});
		return out;
	}
};

/**
 * The team's own palette actions: confirm the next Sunday (only while it needs an answer),
 * For you, the calendar feed. Each goes to the page that does it; nothing is done from here.
 */
const myActionsSource: SearchSource = {
	name: 'my-actions',
	cap: 'team.enter',
	async load(db, viewer) {
		const out: SearchItem[] = [
			{
				kind: 'action',
				key: 'action:for-you',
				href: '/my/for-you',
				title: 'Open For you',
				where: 'Asks, news and changes for you',
				text: '',
				keywords: ['inbox', 'notifications', 'for you', 'new']
			},
			{
				kind: 'action',
				key: 'action:calendar',
				href: '/my/calendar',
				title: 'Subscribe to my calendar',
				where: 'Your Sundays in your calendar app',
				text: '',
				keywords: ['calendar', 'ical', 'webcal', 'google calendar', 'subscribe']
			}
		];
		if (!viewer.rota) return out;
		const next = await nextServing(db, viewer);
		if (next)
			out.push({
				kind: 'action',
				key: 'action:my-next',
				href: '/my',
				title: 'My next Sunday',
				where: `${shortDay(next.service.date)}, ${jobsOf(next.service, viewer.rota)
					.map((j) => `${jobName(j.role)}, ${serviceOn(j.service, next.service)}`)
					.join(' and ')}`,
				text: '',
				keywords: ['next', 'when am i on', 'my sunday', 'shift']
			});
		if (can(viewer.roles, 'swaps.use'))
			out.push({
				kind: 'action',
				key: 'action:swap',
				href: '/my/swap',
				title: 'Swap a Sunday',
				where: 'Trade with someone trained for the job',
				text: 'Ask to swap one of your Sundays. A leader approves it.',
				keywords: ['swap', 'trade', 'switch', 'exchange', 'cover']
			});
		if (next) {
			const [row] = await confirmationsFor(db, [next.service.id]).then((r) =>
				r.filter((c) => c.person === viewer.rota)
			);
			if (!isConfirmed(next.service, viewer.rota, row)) {
				const jobs = jobsOf(next.service, viewer.rota);
				out.unshift({
					kind: 'action',
					key: 'action:confirm-next',
					// #answer: My Sundays puts focus on the answer buttons (+page.svelte).
					href: '/my#answer',
					title: 'Confirm my next Sunday',
					where: `${shortDay(next.service.date)}, ${jobs.map((j) => `${jobName(j.role)}, ${serviceOn(j.service, next.service)}`).join(' and ')}`,
					text: "Say you'll be there.",
					keywords: ['confirm', "i'll be there", 'yes', 'attend']
				});
			}
		}
		return out;
	}
};

/**
 * The person's own next Sunday with a job and not away, counted from the service day that
 * matters now: once their services today are over, from the next day.
 */
async function nextServing(db: D1Database, viewer: SearchViewer) {
	if (!viewer.rota) return null;
	const [todayRows, meta] = await Promise.all([
		servicesInRange(db, viewer.today, viewer.today),
		getMeta(db)
	]);
	const from = serviceDayFor(
		viewer.today,
		viewer.now ?? new Date(),
		todayRows,
		meta?.setup,
		viewer.rota
	);
	return (
		(await sundaysFor(db, viewer.rota, from, 6)).find((m) => m.jobs.length > 0 && !m.away) ?? null
	);
}

/**
 * What the empty palette suggests from (palette.ts `suggestionsFor`): who the person is to
 * the hub and their own next Sunday's jobs. Never anyone else's.
 */
export async function searchNow(db: D1Database, viewer: SearchViewer): Promise<SearchNow> {
	const team = can(viewer.roles, 'team.enter');
	const audience = team ? 'team' : can(viewer.roles, 'worship.enter') ? 'worship' : 'staff';
	const next = team ? await nextServing(db, viewer).catch(() => null) : null;
	return {
		audience,
		coordinator: can(viewer.roles, 'rota.read'),
		next: next
			? {
					date: next.service.date,
					jobs: [...new Set(jobsOf(next.service, viewer.rota!).map((j) => j.tone))]
				}
			: null
	};
}

/** Coordinators: the soonest open job, to ask someone from the overview's list. */
const coverAskSource: SearchSource = {
	name: 'cover-ask',
	cap: 'rota.edit',
	async load(db, viewer) {
		const [first] = await openSlots(db, viewer.today, WEEKS);
		if (!first) return [];
		const j = JOBS[first.slot];
		return [
			{
				kind: 'action',
				key: 'action:ask-cover',
				href: '/admin#attn',
				title: `Ask someone to cover ${jobName(j.role)}, ${serviceOn(j.service, first)}`,
				where: `${shortDay(first.date)}, the next open job`,
				text: 'Pick who to ask from the overview. It lands on their My Schedule.',
				keywords: ['ask', 'cover', 'gap', 'fill', 'open job']
			}
		];
	}
};

/** Appearance and text size, done at once in the browser (`run`). Everyone signed in. */
const lookSource: SearchSource = {
	name: 'look',
	cap: 'guides.read',
	async load() {
		const look = (
			run: SearchItem['run'] & string,
			title: string,
			keywords: string[]
		): SearchItem => ({
			kind: 'action',
			key: `action:${run}`,
			href: '#',
			run,
			title,
			where: 'This device',
			text: '',
			keywords
		});
		return [
			look('theme-dark', 'Switch to dark', ['dark mode', 'night', 'appearance', 'theme']),
			look('theme-light', 'Switch to light', ['light mode', 'day', 'appearance', 'theme']),
			look('text-large', 'Large text', ['bigger', 'font size', 'zoom', 'text size']),
			look('text-standard', 'Standard text', ['normal', 'font size', 'text size']),
			look('text-compact', 'Compact text', [
				'smaller',
				'dense',
				'fit more',
				'font size',
				'text size'
			])
		];
	}
};

/**
 * Gear and the "Something's wrong" cards (docs/REFERENCE.md "Gear, faults and panic cards"). A card is a
 * "Fix it now" result that opens that card. Never an item's private notes or its faults.
 */
const gearSource: SearchSource = {
	name: 'gear',
	cap: 'gear.read',
	async load(db) {
		const [deck, gear] = await Promise.all([loadPanicDeck(db), listGear(db)]);
		return [
			...deck.cards.map((c) => ({
				kind: 'fix' as const,
				key: `panic:${c.slug}`,
				href: `/my/help?card=${c.slug}`,
				title: c.title,
				where: c.job ? `${jobWords(c.job)} help card` : 'Help card',
				text: c.tries.map((t) => t.text).join(' '),
				...(c.job ? { job: c.job } : {}),
				keywords: ['broken', 'help', 'problem', 'wrong', jobWords(c.job)]
			})),
			{
				kind: 'screen' as const,
				key: 'screen:/my/help',
				href: '/my/help',
				title: "Something's wrong?",
				where: 'Academy',
				text: 'What to try when something breaks during a service.',
				keywords: ['panic', 'broken', 'help', 'emergency', 'fault']
			},
			{
				kind: 'screen' as const,
				key: 'screen:/my/gear',
				href: '/my/gear',
				title: 'Gear',
				where: 'Team',
				text: 'The equipment list and how each thing is doing.',
				keywords: ['equipment', 'kit', 'fault', 'report']
			},
			...gear.map((g) => ({
				kind: 'screen' as const,
				key: `gear:${g.id}`,
				href: gearHref(g.id),
				title: g.name,
				where: `Gear, ${g.room || GEAR_KIND_WORDS[g.kind]}`,
				text: g.purpose,
				keywords: ['gear', GEAR_KIND_WORDS[g.kind], jobWords(g.job)]
			}))
		];
	}
};

/**
 * The document library: title, summary, model, the gear it is about and the start of the text
 * inside. Coordinator-only documents are read only for library.manage. A document that is not
 * current says so in the line under its title.
 */
const librarySource: SearchSource = {
	name: 'library',
	cap: 'library.read',
	async load(db, viewer) {
		const [docs, gear] = await Promise.all([
			libraryForSearch(db, { priv: seesPrivate(viewer.roles) }),
			listGear(db)
		]);
		const names = new Map(gear.map((g) => [g.id, g.name]));
		return [
			{
				kind: 'screen' as const,
				key: 'screen:library',
				href: '/wiki/library',
				title: 'Documents and manuals',
				where: 'Academy',
				text: 'The document library: manuals, wiring, procedures and the old paperwork.',
				keywords: ['library', 'manual', 'pdf', 'archive', 'paper']
			},
			...docs.map((d) => ({
				kind: 'document' as const,
				key: `library:${d.id}`,
				href: libraryHref(d.id),
				title: d.title,
				where: [
					d.status === 'current' ? '' : LIBRARY_STATUS_WORDS[d.status].toUpperCase(),
					LIBRARY_KIND_WORDS[d.kind],
					d.room,
					d.dated ? datedWords(d.dated) : ''
				]
					.filter(Boolean)
					.join(', '),
				text: [d.summary, d.model, d.gear.flatMap((id) => names.get(id) ?? []).join(', '), d.text]
					.filter(Boolean)
					.join(' '),
				// Gear names are searched as text, not keywords: a title match must stay on top.
				keywords: [LIBRARY_KIND_WORDS[d.kind], d.model].filter(Boolean)
			}))
		];
	}
};

/** Every source, in the order their items are listed (ties keep this order). */
export const SOURCES: SearchSource[] = [
	guidesSource,
	sundaysSource,
	mySundaysSource,
	myActionsSource,
	coverAskSource,
	actionsSource,
	lookSource,
	checklistsSource,
	newsSource,
	worshipNewsSource,
	shootsSource,
	peopleSource,
	teamSource,
	videosSource,
	pagesSource,
	screensSource,
	placesSource,
	gearSource,
	librarySource
];

/** The search list for one person: only sources their roles allow. A broken source is left out. */
export async function buildSearchIndex(
	db: D1Database,
	viewer: SearchViewer,
	sources: SearchSource[] = SOURCES
): Promise<SearchIndex> {
	const lists = await Promise.all(
		sources
			.filter((s) => can(viewer.roles, s.cap))
			.map((s) =>
				s.load(db, viewer).catch((e) => {
					console.error(`search source "${s.name}" failed`, e);
					return [] as SearchItem[];
				})
			)
	);
	const [now, voice] = await Promise.all([
		searchNow(db, viewer).catch(() => undefined),
		voiceOn(db).catch(() => false)
	]);
	return { today: viewer.today, items: dedupeByHref(lists.flat()), now, voice };
}

/**
 * Two sources can name the same thing (a gear item and the library's copy of it): one row per
 * address and heading, the first source winning, its searched words widened by the later one's.
 * Browser-run actions have no address and are never merged.
 */
export function dedupeByHref(items: SearchItem[]): SearchItem[] {
	const seen = new Map<string, SearchItem>();
	const out: SearchItem[] = [];
	for (const it of items) {
		if (it.run || !it.href) {
			out.push(it);
			continue;
		}
		const k = `${it.href}|${it.title}|${it.heading ?? ''}`;
		const first = seen.get(k);
		if (!first) {
			seen.set(k, it);
			out.push(it);
		} else if (it.keywords?.length) {
			first.keywords = [...new Set([...(first.keywords ?? []), ...it.keywords])];
		}
	}
	return out;
}
