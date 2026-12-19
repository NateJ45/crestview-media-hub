// The Notes and files tab, pure side (docs/SERVICE-PAGE-PLAN.md section 2 "Notes and files"): the
// part's types and the checking of a team's note. Nothing here reads a table; the reads are
// src/lib/server/service-page/files.ts and the one writer is src/lib/server/service-notes.ts.
import type { NeedStatus } from './prep.js';
import type { PageTeam } from './service-page.js';
import type { FileTarget, WorshipWeek } from './worship.js';
import type { ListFile } from './worship-files.js';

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

export interface FilesNeed {
	id: string;
	what: string;
	from: string;
	service: string;
	status: NeedStatus;
	/** When it is due, yyyy-MM-ddTHH:mm (added in step 11 for the edit form). */
	dueAt: string;
}

/** What a manager of the files (`worship.manage`) holds beyond the readers' list. */
export interface FilesManage {
	/** Every file filed under the date, archived ones too, each with how it was read and who looked. */
	files: ListFile[];
	/** The early warning about this date's order, with the file it is about (null: none came). */
	alerts: { title: string; detail: string; docId: string | null }[];
	/** The special and added services a file can be moved to, by date (five weeks back to a year on). */
	targets: FileTarget[];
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
	/** The Sunday prep list for the date (`prep.manage`). */
	prep: FilesNeed[] | null;
	/** May add a file (`worship.manage`). */
	canAddFile: boolean;
	/** The services on the date a file can be given to (`worship.manage`). */
	fileServices: FileTarget[];
	/** A manager's extras (`worship.manage`); null for everyone else. */
	manage: FilesManage | null;
	/** May add, change and remove what we need for the date (`prep.manage`). */
	prepEdit: boolean;
	/** The services on the date, as the prep form names them (the empty choice is every service). */
	prepServices: string[];
	/** Where else a leader goes from here: the usual order (`order.edit`), the slides (`loop.manage`). */
	links: { usualOrder: boolean; loop: boolean };
}

/** True when nothing at all would be drawn, so the tab is not offered as empty furniture. */
export const filesEmpty = (f: FilesPart): boolean =>
	!f.notes.length &&
	!f.orderCame &&
	!f.docs?.latest &&
	!f.readings.length &&
	!f.series &&
	!f.playlists.length &&
	!f.prep &&
	!f.canAddFile;
