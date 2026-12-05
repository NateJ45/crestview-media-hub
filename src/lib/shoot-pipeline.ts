// The shoot pipeline (docs/CREATIVE-TOOLS-PLAN.md part 2): where a shoot's pictures are on the
// way from camera to post, worked out from rows that already exist (shoot claims, library items
// linked by `media.shoot_id`, social posts with a `shoot_id`). Read only, no state of its own.
// Pure: the server reads one query per table (`server/shoot-pipeline.ts`) and hands the rows in.
//
// Never cross: counts only, never who did what or who is slow, no ranking of people. A held
// picture is "Held", neutral, never why or who. Nothing is red; a step not reached is "Not yet".

export type PipeStepKey = 'shot' | 'uploaded' | 'details' | 'released' | 'desk' | 'posted';

/** done: every item is past this step. part: some are. none: nothing to show here yet. */
export type PipeLamp = 'done' | 'part' | 'none';

export const PIPE_STEPS: readonly { key: PipeStepKey; label: string }[] = [
	{ key: 'shot', label: 'Shot' },
	{ key: 'uploaded', label: 'Uploaded' },
	{ key: 'details', label: 'Details added' },
	{ key: 'released', label: 'Released' },
	{ key: 'desk', label: 'On the desk' },
	{ key: 'posted', label: 'Posted' }
];

export interface PipeShoot {
	id: string;
	date: string;
	title: string;
}

export interface PipeClaim {
	shootId: string;
	uploadedAt: string | null;
	/** An archived claim ("I can't now") counts for nothing. */
	archivedAt?: string | null;
}

export interface PipeMedia {
	shootId: string | null;
	status: 'active' | 'archived';
	alt: string;
	releaseOnFile: boolean;
	releaseBy: string;
	held: boolean;
	createdAt: string;
	updatedAt: string;
}

export interface PipePost {
	shootId: string | null;
	state: 'idea' | 'making' | 'ready' | 'posted';
	postedAt: string | null;
	updatedAt: string;
	archivedAt?: string | null;
}

export interface PipeStep {
	key: PipeStepKey;
	label: string;
	lamp: PipeLamp;
	/** The count line under the lamp: "12 uploaded", "4 released, 2 held", "Not yet". */
	words: string;
}

export interface Pipeline {
	shootId: string;
	steps: PipeStep[];
	/** The last step with anything in it; null before the shoot has happened. */
	furthest: PipeStepKey | null;
	/** The first step still waiting, when someone can move it on; null when nothing waits. */
	waiting: PipeStepKey | null;
	/** "Waiting on releases", "All posted", "Not shot yet". */
	summary: string;
	/** For a Needs you row: "30 waiting for a release". Empty when nothing waits. */
	waitingWords: string;
	/** The newest day anything moved (the shoot day at the least), YYYY-MM-DD. */
	lastMoved: string;
	/** Linked library items (active), for the row's facts. */
	pictures: number;
}

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '');

/** The release rule from server/media.ts `isPublicReady`, without the bindings. */
export const pipeReady = (m: PipeMedia) =>
	m.status === 'active' && !!m.alt.trim() && m.releaseOnFile && !!m.releaseBy.trim() && !m.held;

const WAITING_SUMMARY: Record<PipeStepKey, string> = {
	shot: 'Not shot yet',
	uploaded: 'Waiting on uploads',
	details: 'Waiting on details',
	released: 'Waiting on releases',
	desk: 'Being made on the desk',
	posted: 'Waiting to be posted'
};

/**
 * One shoot's pipeline. Rows for other shoots, archived claims, archived posts and archived
 * library items are ignored, so the caller may pass whole query results.
 */
export function pipelineOf(
	shoot: PipeShoot,
	claims: readonly PipeClaim[],
	media: readonly PipeMedia[],
	posts: readonly PipePost[],
	today: string
): Pipeline {
	const live = claims.filter((c) => c.shootId === shoot.id && !c.archivedAt);
	const pics = media.filter((m) => m.shootId === shoot.id && m.status === 'active');
	const desk = posts.filter((p) => p.shootId === shoot.id && !p.archivedAt);

	const marked = live.filter((c) => c.uploadedAt).length;
	const described = pics.filter((m) => m.alt.trim()).length;
	const ready = pics.filter(pipeReady).length;
	const held = pics.filter((m) => m.held).length;
	const posted = desk.filter((p) => p.state === 'posted' || p.postedAt).length;
	const onDesk = desk.length - posted;

	const happened = shoot.date < today;
	const shot: PipeLamp = pics.length || marked || (happened && live.length) ? 'done' : 'none';

	// Uploaded: linked library items first; older shoots fall back to the claims' marks.
	let uploaded: PipeStep;
	if (pics.length) {
		uploaded = { ...base('uploaded'), lamp: 'done', words: `${pics.length} uploaded` };
	} else if (marked) {
		uploaded = {
			...base('uploaded'),
			lamp: marked === live.length ? 'done' : 'part',
			words: `${marked} of ${live.length} said uploaded`
		};
	} else uploaded = { ...base('uploaded'), lamp: 'none', words: 'Not yet' };

	// Details and Released need linked pictures; claims alone cannot say.
	const unlinked = !pics.length && marked > 0;
	const details: PipeStep = {
		...base('details'),
		lamp: !pics.length ? 'none' : described === pics.length ? 'done' : described ? 'part' : 'none',
		words: !pics.length
			? unlinked
				? 'Not linked'
				: 'Not yet'
			: described
				? `${described} with details`
				: 'Not yet'
	};
	const releasable = pics.length - held;
	const released: PipeStep = {
		...base('released'),
		lamp: !pics.length
			? 'none'
			: ready && ready === releasable
				? 'done'
				: ready
					? 'part'
					: held === pics.length
						? 'done'
						: 'none',
		words: !pics.length
			? unlinked
				? 'Not linked'
				: 'Not yet'
			: [ready ? `${ready} released` : '', held ? `${held} held` : ''].filter(Boolean).join(', ') ||
				'Not yet'
	};
	const counts = (['idea', 'making', 'ready'] as const)
		.map((s) => ({ s, c: desk.filter((p) => p.state === s && !p.postedAt).length }))
		.filter((x) => x.c);
	const deskWords: Record<'idea' | 'making' | 'ready', string> = {
		idea: 'idea',
		making: 'being made',
		ready: 'ready'
	};
	const deskStep: PipeStep = {
		...base('desk'),
		lamp: !desk.length
			? 'none'
			: desk.every((p) => p.state === 'ready' || p.state === 'posted' || p.postedAt)
				? 'done'
				: 'part',
		words: !desk.length
			? 'Not yet'
			: onDesk
				? counts
						.map((x) =>
							x.s === 'idea' ? n(x.c, 'idea') : `${x.c} ${deskWords[x.s as 'making' | 'ready']}`
						)
						.join(', ')
				: `${n(desk.length, 'post')}`
	};
	const postedStep: PipeStep = {
		...base('posted'),
		lamp: !desk.length ? 'none' : posted === desk.length ? 'done' : posted ? 'part' : 'none',
		words: posted ? `${posted} posted` : 'Not yet'
	};

	const steps: PipeStep[] = [
		{ ...base('shot'), lamp: shot, words: shot === 'done' ? 'Done' : 'Not yet' },
		uploaded,
		details,
		released,
		deskStep,
		postedStep
	];

	let furthest: PipeStepKey | null = null;
	for (const s of steps) if (s.lamp !== 'none') furthest = s.key;

	// What waits: the first unfinished step a person can move on. Before the shoot nothing
	// waits; with no pictures linked and claims marked, the library is simply not linked yet.
	let waiting: PipeStepKey | null = null;
	let waitingWords = '';
	if (shot === 'done') {
		if (uploaded.lamp !== 'done') {
			waiting = 'uploaded';
			const left = live.length - marked;
			waitingWords = left ? `${n(left, 'upload')} not marked yet` : 'pictures not uploaded yet';
		} else if (pics.length && details.lamp !== 'done') {
			waiting = 'details';
			waitingWords = `${pics.length - described} waiting for details`;
		} else if (pics.length && released.lamp !== 'done') {
			waiting = 'released';
			waitingWords = `${releasable - ready} waiting for a release`;
		} else if (desk.length && deskStep.lamp !== 'done') {
			waiting = 'desk';
			waitingWords = `${n(onDesk, 'post')} still being made`;
		} else if (desk.length && postedStep.lamp !== 'done') {
			waiting = 'posted';
			waitingWords = `${n(desk.length - posted, 'post')} ready, not posted yet`;
		}
	}

	const summary =
		shot !== 'done'
			? WAITING_SUMMARY.shot
			: waiting
				? WAITING_SUMMARY[waiting]
				: desk.length
					? 'All posted'
					: pics.length
						? 'Ready for the desk'
						: unlinked
							? 'Pictures are up, not linked in the library'
							: 'Nothing to show yet';

	const moments = [
		shoot.date,
		...live.map((c) => day(c.uploadedAt)),
		...pics.map((m) => day(m.updatedAt)),
		...pics.map((m) => day(m.createdAt)),
		...desk.map((p) => day(p.updatedAt)),
		...desk.map((p) => day(p.postedAt))
	].filter(Boolean);
	const lastMoved = moments.reduce((a, b) => (b > a ? b : a), shoot.date);

	return {
		shootId: shoot.id,
		steps,
		furthest,
		waiting,
		summary,
		waitingWords,
		lastMoved,
		pictures: pics.length
	};
}

function base(key: PipeStepKey) {
	return { key, label: PIPE_STEPS.find((s) => s.key === key)!.label };
}

/** Days between two YYYY-MM-DD dates (b minus a). */
export function daysBetween(a: string, b: string): number {
	return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** How long a step may sit after the shoot day before a leader hears (Needs you). */
export const STUCK_DAYS = 7;

/**
 * Stuck: the shoot was more than STUCK_DAYS ago, something waits on a step a leader can move
 * (uploads, details, releases, or posts on the desk), and nothing has moved for STUCK_DAYS.
 */
export function isStuck(p: Pipeline, shootDate: string, today: string): boolean {
	if (!p.waiting) return false;
	return daysBetween(shootDate, today) > STUCK_DAYS && daysBetween(p.lastMoved, today) > STUCK_DAYS;
}

/** How far back the Pipeline view and Needs you look. */
export const PIPELINE_DAYS = 60;
