// The service page's Shoots section, pure side (docs/REFERENCE.md "Service page"): the types its
// part fills and the words it shows. The reads are src/lib/server/service-page/shoots.ts and every
// write is the shoot board's own (src/lib/server/shoots.ts).
import type { ShootTemplate } from './shoot-templates.js';
import type { ShootInput, ShootJob, ShootKind } from './shoots.js';

export interface CrewMember {
	/** A first name, never a rota name or a key. */
	who: string;
	mine: boolean;
	job: ShootJob;
	uploaded: boolean;
}

/** "Ask someone" on one shoot: who may be asked, and who has been (first names only). */
export interface ShootAskPart {
	/** The Creative rota's names who hold no spot and have no open ask here. */
	people: string[];
	/** Everyone a leader may put straight on, keyed as their spot would be. */
	team: { key: string; name: string }[];
	/** Who is on it now, for "Take off". */
	on: { key: string; name: string; job: ShootJob; uploaded: boolean }[];
	/** Every spot is taken: nobody can be asked, and putting someone on adds a spot. */
	full: boolean;
	asked: { id: string; person: string; open: boolean; words: string }[];
}

export interface ServiceShoot {
	id: string;
	title: string;
	start: string;
	endTime: string | null;
	place: string;
	kind: ShootKind;
	needs: number;
	/** Still taking people: open, and not past. */
	open: boolean;
	crew: CrewMember[];
	/** The shots' words. Read only by a tab opened before 2026-12-20; `brief` is what is drawn. */
	shots: string[];
	/** The shot list as written (`parseShotList` reads it). */
	brief: string;
	/** Shot key to who got it, first names only. */
	ticks: Record<string, { who: string; mine: boolean }>;
	spots: { mapId: string; names: string[] } | null;
	albumUrl: string | null;
	uploadBy: string | null;
	/** What the form starts from, for `shoots.manage` only; `seen` is the version it was read at. */
	edit: { seen: string; input: ShootInput; ask: ShootAskPart | null } | null;
}

export interface ShootsPart {
	list: ServiceShoot[];
	/** The church's today: the list lights "Now" on the day. */
	today: string;
	/** May add a shoot to this date (`shoots.manage`, a date not past). */
	canAdd: boolean;
	/** May take a spot (`shoots.claim`). */
	canClaim: boolean;
	/** "Start from a template", for someone who may add one. */
	templates: ShootTemplate[];
}

/** "Sam, Pat" or "Nobody yet". */
export const crewWords = (s: Pick<ServiceShoot, 'crew'>): string =>
	s.crew.length ? s.crew.map((c) => (c.mine ? `${c.who} (you)` : c.who)).join(', ') : 'Nobody yet';

/** "1 more needed", or '' once every spot is taken. */
export function crewNeeded(s: Pick<ServiceShoot, 'crew' | 'needs' | 'open'>): string {
	const n = Math.max(0, s.needs - s.crew.length);
	return n && s.open ? `${n} ${s.crew.length ? 'more ' : ''}needed` : '';
}
