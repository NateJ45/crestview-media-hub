// The Notes and files tab, pure side (docs/SERVICE-PAGE-PLAN.md section 2 "Notes and files"): the
// part's types and the checking of a team's note. Nothing here reads a table; the reads are
// src/lib/server/service-page/files.ts and the one writer is src/lib/server/service-notes.ts.
import type { NeedStatus } from './prep.js';
import type { PageTeam } from './service-page.js';
import type { WorshipWeek } from './worship.js';

export const NOTE_MAX = 500;

/**
 * A team's note as typed: line breaks kept (at most one blank line in a row), control characters
 * dropped, trimmed. '' clears it. Too long is refused (null), never cut without saying.
 */
export function cleanNote(raw: string): string | null {
	const t = raw
		.replace(/\r\n?/g, '\n')
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	return t.length > NOTE_MAX ? null : t;
}

/** Where a note is written, for a leader of that team. */
export interface NoteTarget {
	team: 'av' | 'creative' | 'worship';
	serviceId: string;
	/** The version the viewer saw (0: no row yet). */
	version: number;
}

/** One team's note for the date. */
export interface TeamNote {
	/** Unique in the part. */
	key: string;
	team: PageTeam;
	/** "AV Team", or "AV Team, Christmas Eve" when the date holds more than one service row. */
	label: string;
	note: string;
	/** The viewer's own team (it sorts first). */
	yours: boolean;
	/** Present only for a leader of that team. */
	edit: NoteTarget | null;
}

export interface PlaylistLink {
	service: string;
	url: string;
}

export interface FilesShoot {
	id: string;
	title: string;
	start: string;
	place: string;
	shots: string[];
	spots: { mapId: string; names: string[] } | null;
	albumUrl: string | null;
	uploadBy: string | null;
}

export interface FilesNeed {
	id: string;
	what: string;
	from: string;
	service: string;
	status: NeedStatus;
}

/**
 * What the tab holds. Every part is null (or empty) when the viewer may not see it: that is
 * decided on the server, so the page never receives what it must not show.
 */
export interface FilesPart {
	notes: TeamNote[];
	/** The planner's files for the date (`worship.read`); null without it. */
	docs: WorshipWeek | null;
	/** An order of worship has come in. A Creative-only guest sees this and no file. */
	orderCame: boolean;
	/** The readings the order names (`worship.read`). */
	readings: string[];
	/** The prep series on the date (`prep.read`). */
	series: { title: string; preachers: string } | null;
	/** The band's playlist links (`band.read`, band switch on). */
	playlists: PlaylistLink[];
	/** The date's shoots with shot list, spots, album and upload day (`shoots.read`). */
	shoots: FilesShoot[] | null;
	/** The Sunday prep list for the date (`prep.manage`). */
	prep: FilesNeed[] | null;
	/** May add a file (`worship.manage`). */
	canAddFile: boolean;
}

/** True when nothing at all would be drawn, so the tab is not offered as empty furniture. */
export const filesEmpty = (f: FilesPart): boolean =>
	!f.notes.length &&
	!f.orderCame &&
	!f.docs?.latest &&
	!f.readings.length &&
	!f.series &&
	!f.playlists.length &&
	!f.shoots &&
	!f.prep &&
	!f.canAddFile;
