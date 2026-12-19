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
	shots: string[];
	spots: { mapId: string; names: string[] } | null;
	albumUrl: string | null;
	uploadBy: string | null;
	/** What the form starts from, for `shoots.manage` only; `seen` is the version it was read at. */
	edit: { seen: string; input: ShootInput } | null;
}

export interface ShootsPart {
	list: ServiceShoot[];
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
