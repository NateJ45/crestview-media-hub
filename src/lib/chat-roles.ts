// Roles, levels and badges on people in chat (docs/CHAT-NEXT-PLAN.md 1c, docs/REFERENCE.md "Team
// chat"). Pure: the server (chat-people.ts, chat-game.ts) gathers the facts from the team directory,
// the Training tab and the Academy, and these functions turn them into chips and a name colour.
// Read live, never copied. Never red or green (those are status only), always beside a word.
import { JOB_ICONS, type DirectoryJob } from './profiles.js';
import { TEAM_LABELS, type TeamId } from './teams.js';

/** A tone token as a `data-hue` value (app.css): the accent has no hue of its own, it reads blue. */
export const hueOf = (tone: string): string => (tone === 'acc' ? 'blue' : tone);

export type ChipKind = 'leader' | 'team' | 'job' | 'new';

export interface RoleChip {
	kind: ChipKind;
	label: string;
	/** A token stem in app.css (`--sound`, `--acc`...): the chip's colour. Never red or green. */
	tone: string;
	/** Trained jobs and leaders are filled; Learning jobs and "New" are outlined, with their word. */
	filled: boolean;
}

/** The colour of a team when it is the top role. Beside a word, from the shared tokens. */
export const TEAM_TONE: Record<TeamId, string> = {
	av: 'sound',
	creative: 'photo',
	worship: 'stream',
	youth: 'cam'
};

/** A newcomer is "New" for this many days after their first visit (`newcomer_welcome`). */
export const NEW_DAYS = 28;

const JOB_ORDER = Object.keys(JOB_ICONS);

export interface ChipFacts {
	/** Role tags in words from the directory ("AV leader"): leaders only. */
	leaderTags: readonly string[];
	teams: readonly TeamId[];
	jobs: readonly Pick<DirectoryJob, 'job' | 'label' | 'tone' | 'level'>[];
	isNew: boolean;
	/** Youth is left out of chips (it could hint at age). */
	youthOn?: boolean;
}

/**
 * Every chip, strongest first: the leader tags, then the team, then jobs (trained before learning,
 * in the Training tab's order), then "New". A Learning job says the word ("Sound, learning").
 */
export function chipsFor(f: ChipFacts): RoleChip[] {
	const out: RoleChip[] = [];
	for (const t of f.leaderTags.slice(0, 2))
		out.push({ kind: 'leader', label: t, tone: 'acc', filled: true });
	for (const t of f.teams)
		if (t !== 'youth')
			out.push({ kind: 'team', label: TEAM_LABELS[t], tone: TEAM_TONE[t], filled: false });
	const jobs = [...f.jobs].sort(
		(a, b) =>
			Number(a.level === 'training') - Number(b.level === 'training') ||
			JOB_ORDER.indexOf(a.job) - JOB_ORDER.indexOf(b.job)
	);
	for (const j of jobs)
		out.push({
			kind: 'job',
			label: j.level === 'training' ? `${j.label}, learning` : j.label,
			tone: j.tone || 'acc',
			filled: j.level !== 'training'
		});
	if (f.isNew) out.push({ kind: 'new', label: 'New', tone: 'acc', filled: false });
	return out;
}

/**
 * The name colour: the top role's token. Order: leader, then the first TRAINED job, then team.
 * Null when there is nothing to colour by (the name keeps its usual hue).
 */
export function nameTone(chips: readonly RoleChip[]): string | null {
	const pick =
		chips.find((c) => c.kind === 'leader') ??
		chips.find((c) => c.kind === 'job' && c.filled) ??
		chips.find((c) => c.kind === 'team');
	return pick && !/^(red|green|ok|bad)$/.test(pick.tone) ? pick.tone : null;
}

/** The one chip a message line carries: the top role (a leader tag, a trained job, else the team). */
export function topChip(chips: readonly RoleChip[]): RoleChip | null {
	return (
		chips.find((c) => c.kind === 'leader') ??
		chips.find((c) => c.kind === 'job' && c.filled) ??
		chips.find((c) => c.kind === 'team') ??
		null
	);
}

/** Is a first visit still inside the "New" weeks? */
export function isNewcomer(firstSeen: string | null | undefined, now: Date): boolean {
	if (!firstSeen) return false;
	const t = Date.parse(firstSeen);
	return Number.isFinite(t) && now.getTime() - t < NEW_DAYS * 86_400_000 && t <= now.getTime();
}

/** A person's Academy numbers as a profile shows them, from the Academy's own derivations. */
export interface GameCard {
	level: number;
	title: string;
	xp: number;
	/** Earned badges, newest celebrated first. Never a "not yet" badge on someone else. */
	badges: { id: string; name: string; tier: string }[];
}

/** The member card shows at most this many badges; the profile card shows them all. */
export const MEMBER_BADGES = 3;
