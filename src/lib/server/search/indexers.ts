// What goes into the search index, one indexer per source (docs/SEARCH.md "How to add a
// kind"). Each names the topics that make it stale (bumped by the triggers in migration 0045
// and by the rota sync) and returns every row it owns; refresh.ts writes only the changes.
// Visibility is set HERE, per row (cap, aud, owner), and enforced in SQL by query.ts.
// Never an email, phone number, away date, private gear note or quiz answer.
import { adminPages } from '#lib/admin-nav.js';
import { MOVED_SCREENS } from '#lib/moved-screens.js';
import { NOT_NEEDED, isCreativeSlot } from '#lib/rota-types.js';
import { allSlots } from '#lib/slots.js';
import { placeNames, roomOf, serviceNamed, serviceName, jobName } from '#lib/catalog.js';
import { JOBS, NAV_SECTIONS, jobsOf, teamWorkspace } from '#lib/team.js';
import { serviceWords } from '#lib/admin-info.js';
import { checklistSlug } from '#lib/checklists.js';
import { parseWiki, plainText, sections } from '#lib/editor/markdown.js';
import { GEAR_KIND_WORDS, gearHref, jobWords } from '#lib/gear.js';
import { KIND_WORDS, spotsWords } from '#lib/shoots.js';
import { shotListWords } from '#lib/shot-list.js';
import { validatePageMeta } from '#lib/blocks/validate.js';
import { defaultPage, PAGE_INFO } from '#lib/content/pages/index.js';
import { guideLength } from '#lib/content/learn.js';
import { getTrainingLinks } from '../training-links.js';
import { getGlossary } from '../glossary.js';
import { TERMS_PAGE, termAnchor } from '#lib/glossary.js';
import { areaLabel } from '#lib/wiki/types.js';
import { addDays, dateWords, shortDay } from '#lib/search/dates.js';
import { addPlaces, jobPlace, MY_SETTINGS, SWITCH_PLACES, type Place } from '#lib/search/places.js';
import { listChecklists, listPeople, listTraining, servicesInRange, todayIso } from '../db.js';
import { loadCatalog } from '../catalog.js';
import { publishedPage } from '../public-pages.js';
import { liveCourses } from '../courses.js';
import { listPanicRecords } from '../panic-cards.js';
import { listGear } from '../gear.js';
import { listMaps } from '../gear-maps.js';
import { listFaults } from '../faults.js';
import { listShoots } from '../shoots.js';
import { listEvents } from '../events.js';
import { eventTeams, eventTimeWords, openWords, teamsWords } from '#lib/events.js';
import { TEAM_LABELS } from '#lib/teams.js';
import { listDocuments } from '../documents.js';
import { ANNOUNCEMENT_KIND, readAnnouncementMeta, audienceWords } from '#lib/announcements.js';
import { liveMeetings } from '../meetings.js';
import { OFFICE_NAME, hourWords } from '#lib/faith/select.js';
import type { OfficeId } from '#lib/faith/texts.js';

const OFFICE_IDS: readonly OfficeId[] = ['morning', 'noonday', 'evening', 'compline'];

/** Other words people use for an office, so "matins" or "night prayer" finds it. */
const OFFICE_WORDS: Record<OfficeId, string> = {
	morning: 'matins morning',
	noonday: 'midday noon',
	evening: 'vespers evensong evening',
	compline: 'night prayer bedtime'
};

/** Extra search words for a nav screen whose name alone is not what people type. */
const SCREEN_WORDS: Record<string, string> = {
	// What the page was called until 2027, and what somebody looking for it would type.
	'/admin/enquiries': 'enquiries enquiry signup signed up new volunteers want to join',
	'/my/faith':
		'faith today’s reading devotions devotional spurgeon catechism m’cheyne mcheyne heidelberg creed bible collect'
};
import { livePaths } from '../training-paths.js';
import { loadDirectory } from '../profiles.js';
import { DRILLS, drillHref } from '#lib/practice/drills.js';
import { TRAINERS, TRAINER_CAP } from '#lib/trainers.js';
import { pageText } from '../search-sources.js';
import type { SearchUnit } from './units.js';
import { library, libraryNow } from './library.js';
import { chatFileIndexRows, chatIndexRows, chatIndexStamp } from '../chat.js';
import { snippetOf } from '#lib/chat.js';
import { scheduleWeek } from '#lib/schedule-link.js';
import { placeOn, jobWordsOn } from '#lib/service-words.js';

export interface IndexContext {
	today: string;
}

export interface Indexer {
	source: string;
	/** Topics in search_changes that make this source stale. */
	topics: string[];
	/** Rebuilt when the day changes too (it only holds what is still ahead). */
	daily?: boolean;
	/** For a table with no trigger of ours: anything that changes when its rows do. */
	stamp?: (db: D1Database) => Promise<string>;
	build: (db: D1Database, ctx: IndexContext) => Promise<SearchUnit[]>;
}

/** Weeks of Sundays kept, the same window as the Schedule. */
const WEEKS = 8;

/** The room some words are about: a place named in them, else the service they mention. */
function roomIn(s: string): string {
	const found = placeNames().find((r) => s.toLowerCase().includes(r.toLowerCase()));
	if (found) return found;
	const service = serviceNamed(s);
	return service ? roomOf(service) : '';
}

/** Job keys as the guides use them: sound, pp, stream, cam, photo, video. */
export function jobKey(job: string): string {
	const j = job.toLowerCase();
	if (/^(pro ?presenter|pp|slides)$/.test(j)) return 'pp';
	if (/^(camera|cam)$/.test(j)) return 'cam';
	return ['sound', 'stream', 'photo', 'video'].includes(j) ? j : '';
}

const jobList = (jobs: readonly string[]) => [...new Set(jobs.map(jobKey).filter(Boolean))];

interface WikiRow {
	slug: string;
	title: string;
	summary: string;
	area: string;
	jobs: string;
	symptoms: string;
	body: string;
	updated_at: string;
}

const strings = (json: string): string[] => {
	try {
		const v = JSON.parse(json);
		return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
	} catch {
		return [];
	}
};

async function wikiRows(db: D1Database): Promise<WikiRow[]> {
	const { results } = await db
		.prepare(
			`SELECT slug, title, summary, area, jobs, symptoms, body, updated_at
			 FROM wiki_pages WHERE archived_at IS NULL AND unpublished = 0`
		)
		.all<WikiRow>();
	return results;
}

/** One unit per page (summary and intro) and one per h2 / h3 section. */
function pageUnits(
	p: WikiRow,
	base: Omit<SearchUnit, 'uid' | 'seq' | 'href' | 'body' | 'heading'> & { path: string },
	prefix: string
): SearchUnit[] {
	const { path, ...rest } = base;
	const secs = sections(parseWiki(p.body));
	return secs.map((s, i) => ({
		...rest,
		uid: `${prefix}:${p.slug}:${s.anchor ?? ''}`,
		seq: i,
		heading: i ? s.heading : '',
		body: i ? s.text : `${p.summary} ${s.text}`,
		// "What it looks like" belongs to the page, so only its first unit is found by it.
		keywords: i ? '' : [...strings(p.symptoms), rest.keywords ?? ''].join(' '),
		href: s.anchor && i ? `${path}#${s.anchor}` : path
	}));
}

const guides: Indexer = {
	source: 'guides',
	topics: ['wiki'],
	async build(db) {
		const rows = await wikiRows(db);
		return rows
			.filter((p) => p.area !== 'course' && !p.slug.startsWith('learn/'))
			.flatMap((p) =>
				pageUnits(
					p,
					{
						kind: p.area === 'troubleshooting' ? 'fix' : 'guide',
						ref: `guide:${p.slug}`,
						title: p.title,
						path: `/wiki/${p.slug}`,
						cap: 'guides.read',
						room: roomIn(`${p.title} ${p.slug.replace(/-/g, ' ')}`),
						jobs: jobList(strings(p.jobs)),
						status: 'current',
						date: p.updated_at.slice(0, 10),
						note: areaLabel(p.area)
					},
					'guide'
				)
			);
	}
};

/** Courses, and the lesson text of each, to the lesson's own address. */
const courses: Indexer = {
	source: 'courses',
	topics: ['wiki', 'doc:course'],
	async build(db) {
		const [list, rows] = await Promise.all([liveCourses(db), wikiRows(db)]);
		const bySlug = new Map(rows.map((r) => [r.slug, r]));
		return list.flatMap((c) => {
			// Worship-team courses: the team and the worship roles (courseVisibleTo); viewer.ts gives
			// `course:worship` to exactly those. Every other course: the team.
			const aud = c.meta.team === 'worship' ? ['course:worship'] : ['has:team.enter'];
			const jobs = jobList(c.meta.job ? [c.meta.job] : []);
			const units: SearchUnit[] = [
				{
					uid: `course:${c.slug}`,
					kind: 'course',
					ref: `course:${c.slug}`,
					title: c.title,
					body: c.meta.summary,
					keywords: 'course training quiz learn',
					href: `/my/learn/c/${c.slug}`,
					cap: 'guides.read',
					aud,
					jobs,
					note: `${c.meta.lessons.length} lessons`
				}
			];
			c.meta.lessons.forEach((l) => {
				const page = bySlug.get(l.guide);
				if (!page) return;
				units.push(
					...pageUnits(
						page,
						{
							kind: 'lesson',
							ref: `lesson:${c.slug}/${l.id}`,
							title: page.title,
							path: `/my/learn/c/${c.slug}/${l.id}`,
							cap: 'guides.read',
							aud,
							jobs,
							status: 'current',
							note: c.title
						},
						`lesson:${c.slug}/${l.id}`
					)
				);
			});
			return units;
		});
	}
};

/**
 * One unit per step. Editors land on the editor, the AV team on the step in their checklist view.
 * Nobody else finds the steps: the lists are AV only (`checklists.use`).
 */
const checklists: Indexer = {
	source: 'checklists',
	topics: ['rota', 'doc:checklist'],
	async build(db) {
		const lists = await listChecklists(db);
		return lists.flatMap((c) => {
			const slug = checklistSlug(c.service, c.role);
			const title = `${serviceName(c.service)} ${jobName(c.role)} checklist`;
			const common = {
				kind: 'checklist' as const,
				ref: `checklist:${slug}`,
				title,
				keywords: `${c.role} ${jobName(c.role)} ${c.service} ${serviceName(c.service)}`,
				cap: 'guides.read' as const,
				room: roomIn(c.service),
				jobs: jobList([c.role]),
				status: 'current' as const
			};
			return c.steps.flatMap((step, i): SearchUnit[] => {
				const id = c.ids?.[i] ?? String(i);
				const more = c.more?.[i]?.length ? plainText({ blocks: c.more[i], headings: [] }) : '';
				const unit = {
					...common,
					seq: i,
					heading: `Step ${i + 1} of ${c.steps.length}`,
					body: `${step} ${more}`
				};
				return [
					{
						...unit,
						uid: `checklist:${slug}:${id}:edit`,
						href: `/admin/checklists/${slug}`,
						aud: ['has:checklists.edit']
					},
					{
						...unit,
						uid: `checklist:${slug}:${id}:team`,
						href: `/my/checklist?show=${slug}#step-${encodeURIComponent(id)}`,
						aud: ['lacks:checklists.edit', 'has:checklists.use']
					}
				];
			});
		});
	}
};

/** The "Something's wrong" cards: the card, and each thing to try. */
const help: Indexer = {
	source: 'help',
	topics: ['doc:panic'],
	async build(db) {
		const records = (await listPanicRecords(db)).filter((r) => !r.archived);
		return records.flatMap((c) => {
			const jobs = jobList([c.job]);
			const room = roomIn(`${c.title} ${c.slug.replace(/-/g, ' ')}`);
			const common = {
				kind: 'help' as const,
				ref: `help:${c.slug}`,
				title: c.title,
				cap: 'gear.read' as const,
				jobs,
				room,
				status: 'current' as const,
				note: `Something's wrong, ${jobWords(c.job)}`
			};
			return [
				{
					...common,
					uid: `help:${c.slug}`,
					seq: 0,
					body: c.tries.map((t) => t.text).join(' '),
					keywords: `${c.slug.replace(/-/g, ' ')} broken problem wrong help ${jobWords(c.job)}`,
					href: `/my/help?card=${c.slug}`
				},
				...c.tries.map((t, i): SearchUnit => ({
					...common,
					uid: `help:${c.slug}:${i + 1}`,
					seq: i + 1,
					heading: `Try ${i + 1}`,
					body: t.text,
					href: `/my/help?card=${c.slug}&step=${i + 1}`
				}))
			];
		});
	}
};

const gear: Indexer = {
	source: 'gear',
	topics: ['gear'],
	async build(db) {
		const items = await listGear(db);
		return items.map((g) => ({
			uid: `gear:${g.id}`,
			kind: 'gear',
			ref: `gear:${g.id}`,
			title: g.name,
			body: g.purpose,
			keywords: `gear equipment ${GEAR_KIND_WORDS[g.kind]} ${jobWords(g.job)} ${g.room}`,
			href: gearHref(g.id),
			cap: 'gear.read',
			room: g.room,
			jobs: jobList(g.job ? [g.job] : []),
			date: g.updatedAt.slice(0, 10)
		}));
	}
};

/** A booth map by its name and room only: never a box name, a gear detail or a note. */
const gearMaps: Indexer = {
	source: 'gear-map',
	topics: ['gear-map'],
	async build(db) {
		const maps = await listMaps(db, { kind: 'signal' });
		return maps.map((m) => ({
			uid: `gear-map:${m.id}`,
			kind: 'gear-map',
			ref: `gear-map:${m.id}`,
			title: m.name,
			body: `Booth signal path for ${m.room}.`,
			keywords: 'booth map signal path wiring diagram what feeds what cables',
			href: `/my/gear/map/${m.id}`,
			cap: 'gear.read',
			room: m.room,
			date: m.updatedAt.slice(0, 10)
		}));
	}
};

/** Coordinators only: the words of each open or recent fault. Never who reported it. */
const faults: Indexer = {
	source: 'faults',
	topics: ['faults', 'gear'],
	async build(db) {
		const list = await listFaults(db);
		return list
			.filter((f) => !f.archivedAt)
			.map((f) => ({
				uid: `fault:${f.id}`,
				kind: 'fault',
				ref: `fault:${f.id}`,
				title: f.gearName || 'A fault',
				heading: f.state === 'fixed' ? 'Fixed' : f.state === 'looking' ? 'Being looked at' : 'New',
				body: f.what,
				keywords: 'fault problem broken report',
				href: `/my/gear/faults?item=${f.id}`,
				cap: 'faults.manage',
				room: f.room,
				status: f.state === 'fixed' ? 'historical' : 'current',
				date: f.createdAt.slice(0, 10)
			}));
	}
};

/** First name and jobs. Everyone lands on the person's panel on People, where a leader also changes
 *  their jobs and details; someone not listed there (Not on rota) opens their full page. */
const people: Indexer = {
	source: 'people',
	topics: ['rota', 'profiles'],
	async build(db) {
		const [roster, training, directory] = await Promise.all([
			listPeople(db),
			listTraining(db),
			loadDirectory(db, { person: '', moderate: false })
		]);
		const out: SearchUnit[] = [];
		const listed = new Set(directory.map((p) => p.rota));
		for (const p of roster) {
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
			out.push({
				uid: `person:${p.rota}:admin`,
				kind: 'person',
				ref: `person:${p.rota}`,
				title: p.rota,
				body: [p.status, jobs.join(', ')].filter(Boolean).join(', '),
				keywords: jobs.join(' '),
				href: listed.has(p.rota)
					? `/my/team/people?who=${encodeURIComponent(p.rota)}`
					: `/admin/people/${encodeURIComponent(p.rota)}`,
				cap: 'rota.read',
				jobs: jobList(jobs.map((j) => j.replace(' (learning)', '')))
			});
		}
		for (const p of directory) {
			const jobs = p.jobs.map((j) => (j.level === 'trained' ? j.label : `${j.label} (learning)`));
			out.push({
				uid: `person:${p.rota}:team`,
				kind: 'person',
				ref: `person:${p.rota}`,
				title: p.name,
				body: [...p.tags, jobs.join(', ')].filter(Boolean).join(', '),
				keywords: `${p.rota} ${p.jobs.map((j) => j.label).join(' ')} who is who profile`,
				href: `/my/team/people?who=${encodeURIComponent(p.rota)}`,
				cap: 'team.directory',
				aud: ['lacks:rota.read'],
				jobs: jobList(p.jobs.map((j) => j.label))
			});
		}
		return out;
	}
};

const news: Indexer = {
	source: 'news',
	topics: [`doc:${ANNOUNCEMENT_KIND}`],
	async build(db) {
		const docs = await listDocuments(db, ANNOUNCEMENT_KIND);
		return docs.flatMap((d): SearchUnit[] => {
			if (d.status !== 'published' || !d.published) return [];
			const m = readAnnouncementMeta(d.published.meta);
			const unit = {
				kind: 'news' as const,
				ref: `news:${d.slug}`,
				title: d.published.title,
				body: plainText(parseWiki(d.published.body)),
				keywords: 'news announcement update',
				date: d.published.at.slice(0, 10),
				note: audienceWords(m.audience)
			};
			return [
				{
					...unit,
					uid: `news:${d.slug}`,
					href: `/my/news/${d.slug}`,
					cap: 'team.enter',
					aud: [`news:${m.audience}`]
				},
				{
					...unit,
					uid: `news:${d.slug}:worship`,
					href: `/worship-team/news#${d.slug}`,
					cap: 'worship.enter',
					aud: [`news:${m.audience}`, 'lacks:team.enter']
				}
			];
		});
	}
};

const meetings: Indexer = {
	source: 'meetings',
	topics: ['doc:meeting'],
	daily: true,
	async build(db, { today }) {
		const list = (await liveMeetings(db)).filter((m) => m.date >= today);
		return list.map((m) => ({
			uid: `meeting:${m.slug}`,
			kind: 'meeting',
			ref: `meeting:${m.slug}`,
			title: m.title,
			body: `${shortDay(m.date)}, ${m.start} to ${m.end}. ${m.place}. ${plainText(parseWiki(m.note))}`,
			keywords: `meeting rehearsal ${dateWords(m.date).join(' ')}`,
			href: `/my/for-you?g=meetings&item=${encodeURIComponent(`meeting:${m.slug}`)}`,
			cap: 'notices.read',
			aud: [`meeting:${m.audience}`],
			room: roomIn(m.place),
			date: m.date,
			until: m.date
		}));
	}
};

const shoots: Indexer = {
	source: 'shoots',
	topics: ['shoots'],
	daily: true,
	async build(db, { today }) {
		const list = await listShoots(db);
		return list
			.filter((s) => s.status === 'open' && s.date >= today)
			.map((s) => ({
				uid: `shoot:${s.id}`,
				kind: 'shoot',
				ref: `shoot:${s.id}`,
				title: s.title,
				body: `${shortDay(s.date)}, ${KIND_WORDS[s.kind]}${s.place ? `, ${s.place}` : ''}. ${spotsWords(s)}. ${shotListWords(s.brief).join('. ')}`,
				keywords: `shoot photo video creative ${dateWords(s.date).join(' ')}`,
				href: `/my/shoots?open=${s.id}`,
				cap: 'shoots.read',
				jobs: s.kind === 'both' ? ['photo', 'video'] : [s.kind],
				date: s.date,
				until: s.date
			}));
	}
};

/**
 * Events off the Sunday grid (docs/REFERENCE.md "Events rota"): open ones still ahead, one unit each, seen
 * only by readers of that event's team (`events.read` plus the `event:<team>` token, which the
 * viewer holds for `readableTeams`). The title, day, time, room, notes, team and the role names
 * with how many are open: never who holds a place.
 */
const events: Indexer = {
	source: 'events',
	topics: ['events'],
	daily: true,
	async build(db, { today }) {
		const list = await listEvents(db, { from: today });
		return list.map((e) => ({
			uid: `event:${e.id}`,
			kind: 'event' as const,
			ref: `event:${e.id}`,
			title: e.title,
			body: [
				`${shortDay(e.date)}, ${eventTimeWords(e)}${e.place ? `, ${e.place}` : ''}. ${teamsWords(e)}. ${openWords(e)}.`,
				e.roles.length ? `Crew: ${e.roles.map((r) => r.name).join(', ')}.` : '',
				e.notes
			]
				.filter(Boolean)
				.join(' '),
			keywords: `event events crew ${teamsWords(e).toLowerCase()} ${dateWords(e.date).join(' ')}`,
			href: `/my/events?open=${e.id}`,
			cap: 'events.read' as const,
			aud: eventTeams(e).map((t) => `event:${t}`),
			date: e.date,
			until: e.date
		}));
	}
};

const paths: Indexer = {
	source: 'paths',
	topics: ['doc:path'],
	async build(db) {
		const list = await livePaths(db);
		return list.flatMap((p) =>
			p.steps.map((s, i) => ({
				uid: `path:${p.job}:${s.id}`,
				kind: 'path' as const,
				ref: `path:${p.job}`,
				seq: i,
				title: p.title,
				heading: `Step ${i + 1}`,
				body: s.title,
				keywords: `${p.job} learn training path`,
				href: `/my/learn/paths?job=${encodeURIComponent(String(p.job))}#step-${s.id}`,
				cap: 'team.enter' as const,
				jobs: jobList([String(p.job)])
			}))
		);
	}
};

/** Coordinators: every row ahead with who is on. Everyone else: only their own Sundays. */
const sundays: Indexer = {
	source: 'sundays',
	topics: ['rota'],
	daily: true,
	async build(db, { today }) {
		const rows = await servicesInRange(db, today, addDays(today, WEEKS * 7 - 1));
		const out: SearchUnit[] = [];
		for (const s of rows) {
			const title = s.special && s.note ? `${shortDay(s.date)}, ${s.note}` : shortDay(s.date);
			const seats = allSlots(s.slots, s.date);
			const who = seats.filter((k) => s.slots[k] && s.slots[k] !== NOT_NEEDED);
			const open = seats.filter((k) => !isCreativeSlot(k) && !s.slots[k]).length;
			const common = {
				kind: 'sunday' as const,
				ref: `sunday:${s.id}`,
				title,
				keywords: `${dateWords(s.date).join(' ')} ${s.note}`,
				date: s.date,
				until: s.date
			};
			out.push({
				...common,
				uid: `sunday:${s.id}`,
				heading: open ? `${open} job${open === 1 ? '' : 's'} open` : 'Every job filled',
				body: who.map((k) => `${jobWordsOn(k, s)}: ${s.slots[k]}`).join('. '),
				href: scheduleWeek(s.date),
				cap: 'rota.read'
			});
			for (const name of new Set(who.map((k) => s.slots[k] as string))) {
				const mine = jobsOf(s, name);
				out.push({
					...common,
					uid: `sunday:${s.id}:${name}`,
					body: `You: ${mine.map((j) => `${jobName(j.role)}, ${placeOn(s) ?? serviceName(j.service)}`).join(' and ')}`,
					href: `/my/checklist?id=${encodeURIComponent(s.id)}`,
					cap: 'team.enter',
					aud: ['lacks:rota.read'],
					owner: name,
					jobs: jobList(mine.map((j) => j.role))
				});
			}
		}
		return out;
	}
};

const videos: Indexer = {
	source: 'videos',
	topics: ['code', 'doc:links'],
	async build(db) {
		return (await getTrainingLinks(db)).guides.map((g) => ({
			uid: `video:${g.href}`,
			kind: 'video',
			ref: `video:${g.href}`,
			title: g.title,
			body: g.blurb,
			keywords: g.jobs.filter((j) => j !== 'general').join(' '),
			href: g.href,
			cap: 'guides.read',
			jobs: jobList(g.jobs),
			note: [g.source, g.kind, guideLength(g.minutes)].filter(Boolean).join(', ')
		}));
	}
};

// Glossary terms: one unit each, opening the term on the A to Z page. The words are plain
// meanings a coordinator wrote (no people, no contacts). The A to Z page is in the team area,
// so the units need team.enter (worship-only readers and church staff still see the cards).
const glossary: Indexer = {
	source: 'glossary',
	topics: ['code', 'doc:glossary'],
	async build(db) {
		return (await getGlossary(db)).map((t) => ({
			uid: `term:${t.id}`,
			kind: 'term',
			ref: `term:${t.id}`,
			title: t.term,
			body: [t.short, t.more].filter(Boolean).join(' '),
			keywords: ['glossary meaning what is', ...t.aliases].join(' '),
			href: `${TERMS_PAGE}#${termAnchor(t.id)}`,
			cap: 'team.enter'
		}));
	}
};

const pages: Indexer = {
	source: 'pages',
	topics: ['doc:page'],
	async build(db) {
		return Promise.all(
			PAGE_INFO.map(async (p): Promise<SearchUnit> => {
				let meta = defaultPage(p.slug);
				try {
					const live = await publishedPage(db, p.slug);
					const checked = live ? validatePageMeta(live.meta) : null;
					if (checked?.ok) meta = checked.meta;
				} catch {
					// The code default stands in, as on the page itself.
				}
				return {
					uid: `page:${p.slug}`,
					kind: 'page',
					ref: `page:${p.slug}`,
					title: p.label,
					body: [meta.seo.description, ...pageText(meta.blocks)].join(' '),
					keywords: meta.seo.title,
					href: p.path,
					cap: 'guides.read',
					note: 'Public page'
				};
			})
		);
	}
};

/** A job or a setting by its own name, the same rows as the quick search (#lib/search/places.ts). */
const placeUnit = (p: Place): SearchUnit => ({
	uid: `screen:${p.cap}:${p.href}`,
	kind: 'screen',
	ref: `screen:${p.href}`,
	title: p.title,
	body: p.text,
	keywords: p.words,
	href: p.href,
	cap: p.cap,
	note: p.where
});

/**
 * Every job in use: its panel on People, for whoever leads its team (`lead:<team>`, viewer.ts). With
 * the two forms there, "Add a person" and "Add a job", for each of those teams.
 */
const jobs: Indexer = {
	source: 'jobs',
	topics: ['code'],
	// Adding, renaming or retiring a job counts up here, and so does a team's new name ("AV job").
	stamp: async (db) =>
		(
			await db
				.prepare(
					`SELECT COUNT(*) || ':' || COALESCE(SUM(version), 0) || ':' ||
					   COALESCE((SELECT MAX(changed_at) FROM teams), '') AS s FROM jobs`
				)
				.first<{ s: string }>()
		)?.s ?? '',
	async build(db) {
		const used = (await loadCatalog(db)).jobs.filter((j) => !j.retired);
		const unit = (team: string, p: Place) => ({ ...placeUnit(p), aud: [`lead:${team}`] });
		return [
			...used.map((j) => unit(j.team, jobPlace(j))),
			...[...new Set(used.map((j) => j.team))].flatMap((t) => addPlaces(t).map((p) => unit(t, p)))
		];
	}
};

/** The hub's own screens. The palette also matches these in the browser, instantly. */
const screens: Indexer = {
	source: 'screens',
	topics: ['code'],
	async build() {
		const screen = (
			href: string,
			title: string,
			body: string,
			cap: SearchUnit['cap'],
			note: string,
			keywords = ''
		): SearchUnit => ({
			uid: `screen:${cap}:${href}`,
			kind: 'screen',
			ref: `screen:${href}`,
			title,
			body,
			keywords,
			href,
			cap,
			note
		});
		// The Chat screens exist only while chat is open to the person (teamChat on, and a young
		// person only with chatMinors): `chat:on` is a token scopeFor gives only then.
		const chatOnly = (u: SearchUnit): SearchUnit => ({ ...u, aud: ['chat:on'] });
		return [
			...teamWorkspace.map((t) => {
				const u = screen(
					t.href,
					t.label,
					'',
					t.cap ?? t.anyCap?.[0] ?? 'team.enter',
					NAV_SECTIONS.find((x) => x.id === t.section)!.label,
					SCREEN_WORDS[t.href] ?? ''
				);
				return t.chat ? chatOnly(u) : u;
			}),
			// The four offices by name (docs/REFERENCE.md "Faith across the hub"): same audience as
			// the reader (team.enter), facts only, no prayer text in the index.
			...OFFICE_IDS.map((id) =>
				screen(
					`/my/office?office=${id}`,
					OFFICE_NAME[id],
					`Daily Office. ${hourWords(id).replace(/\.?$/, '.')}`,
					'team.enter',
					'Prayer',
					`pray prayer daily office book of common prayer ${OFFICE_WORDS[id]}`
				)
			),
			// A moved list is found at its new place; only its one-item editors keep the old address.
			...adminPages
				.filter((p) => !p.moved || p.moved.listHere)
				.map((p) =>
					screen(
						p.href,
						p.label,
						p.lede,
						p.cap,
						'Leaders area',
						[p.title, SCREEN_WORDS[p.href]].filter(Boolean).join(' ')
					)
				),
			...MOVED_SCREENS.map((p) => {
				const u = screen(p.href, p.label, p.lede, p.cap, 'For leaders', p.keywords);
				return p.needs === 'chat' ? chatOnly(u) : u;
			}),
			...[...MY_SETTINGS, ...SWITCH_PLACES].map(placeUnit),
			screen('/wiki', 'Guides', '', 'guides.read', 'Academy', 'wiki help how to'),
			// Pages that sit inside another destination (an `also` of My Sundays or the Academy).
			screen(
				'/my/swap',
				'Swap a Sunday',
				'Trade a job with someone. The rota changes only when a leader approves.',
				'swaps.use',
				'Services',
				'swap trade exchange give away cover'
			),
			screen(
				'/my#away',
				'Days away',
				"Press the days you can't serve on your month, so nobody puts you on.",
				'team.enter',
				'My Schedule',
				"availability when I can't serve away holiday unavailable busy"
			),
			screen(
				'/my/learn/practice',
				'Practice',
				'Short warm-ups for the booth. Opt in, never timed against anyone.',
				'practice.play',
				'Academy',
				'drills games warm up practise'
			),
			// The three trainers (Academy pages with no tab of their own, #lib/trainers.ts), by every
			// name the booth uses. Same capability as the pages: never worship-only or church staff.
			...TRAINERS.map((t) =>
				screen(
					t.href,
					`${t.title} trainer`,
					`${t.line} ${t.modes.map((m) => m.label).join(', ')}.`,
					TRAINER_CAP,
					`Academy, ${t.title}`,
					t.keywords
				)
			),
			...DRILLS.map((d) =>
				screen(
					drillHref(d),
					d.title,
					`${d.skill} ${d.how}`,
					'practice.play',
					`Practice, ${d.job}`,
					`drill practice ${d.job}`
				)
			),
			screen(
				'/wiki/library',
				'Documents and manuals',
				'',
				'library.read',
				'Academy',
				'library manual pdf equipment'
			),
			screen(
				'/worship-team',
				'My Schedule',
				'Your dates with the band.',
				'worship.enter',
				'Worship'
			)
		];
	}
};

/**
 * Text read from pictures and scans (AI, off by default), marked until a person confirms.
 * Who may see it, its title and its address come from the file as it is NOW, never from when
 * it was read: an archived or restricted file takes its words with it. A source not known
 * here shows nothing.
 */
const reads: Indexer = {
	source: 'reads',
	topics: ['reads', 'wiki'],
	// A library document can be archived or restricted without anything of ours changing.
	stamp: (db) => library.stamp!(db),
	async build(db) {
		const { results } = await db
			.prepare(
				`SELECT id, source, ref, text, state FROM search_reads
				 WHERE state IN ('read', 'confirmed') AND text <> ''`
			)
			.all<{ id: string; source: string; ref: string; text: string; state: string }>();
		if (!results.length) return [];
		const [pages, documents] = await Promise.all([wikiRows(db), libraryNow(db)]);
		return results.flatMap((r): SearchUnit[] => {
			const common = {
				uid: `read:${r.id}`,
				kind: 'document' as const,
				heading: 'What it says',
				body: r.text,
				note: r.state === 'confirmed' ? '' : 'Read automatically, may contain mistakes'
			};
			if (r.source === 'library') {
				const d = documents.get(r.ref);
				return d ? [{ ...common, ...d, ref: `document:${r.ref}` }] : [];
			}
			if (r.source !== 'wiki') return [];
			const page = pages.find(
				(p) => p.area !== 'course' && !p.slug.startsWith('learn/') && p.body.includes(r.ref)
			);
			return page
				? [
						{
							...common,
							ref: `picture:${r.ref}`,
							title: `Picture in ${page.title}`,
							href: `/wiki/${page.slug}`,
							cap: 'guides.read'
						}
					]
				: [];
		});
	}
};

/**
 * Team chat messages (step 4, docs/SEARCH.md "Chat messages"). One unit per message the team can
 * still see (never taken down or hidden), and none while teamChat is off. Each carries the one
 * audience token `chat:<room>`, which a searcher holds only for rooms they may open right now
 * (`chatSearchTokens` in server/chat.ts, the same doors as `accessForRoom`), so results, counts,
 * snippets and spelling all stop at the room. The title is the room's words, the note its place
 * words; never the writer, an email, a phone or an away date (units.ts scrubs contacts too).
 * Never sent to a model (NOT_SENT).
 */
const chat: Indexer = {
	source: 'chat',
	topics: ['chat', 'shoots', 'events'],
	stamp: (db) => chatIndexStamp(db),
	async build(db) {
		const [messages, files] = await Promise.all([chatIndexRows(db), chatFileIndexRows(db)]);
		const said = messages.map((m) => ({
			uid: `chat:${m.id}`,
			kind: 'chat' as const,
			ref: `chat:${m.id}`,
			title: m.title,
			body: snippetOf(m.body, 1000),
			keywords: 'chat message',
			href: m.href,
			cap: 'chat.read' as const,
			aud: [`chat:${m.room}`],
			date: todayIso(new Date(m.at)),
			note: m.place.replace(/^in /, 'In ').replace(/^on /, 'On ')
		}));
		// A file's name (build E): its own unit, `chat:<message>:<file>` so the filters find the
		// message by the leading number, with the same room audience as the message.
		const named = files.map((f) => ({
			uid: `chatfile:${f.id}`,
			kind: 'chat' as const,
			ref: `chat:${f.message}:${f.id}`,
			title: f.title,
			body: f.name,
			keywords: 'chat file attachment',
			href: f.href,
			cap: 'chat.read' as const,
			aud: [`chat:${f.room}`],
			date: todayIso(new Date(f.at)),
			note: `File ${f.place}`
		}));
		return [...said, ...named];
	}
};

export const INDEXERS: Indexer[] = [
	guides,
	courses,
	checklists,
	help,
	gear,
	gearMaps,
	faults,
	people,
	news,
	meetings,
	shoots,
	events,
	paths,
	sundays,
	videos,
	glossary,
	pages,
	screens,
	jobs,
	reads,
	library,
	chat
];
