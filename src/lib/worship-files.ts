// The worship files a leader fixes, pure side (step 11: /admin/worship moved to the service page's
// Files, and to Switches for a file on a date with no service). One file as a leader's list draws
// it, how it was read in words, and the services a file can be moved to on a date. No table is
// read here; the reads are `server/worship-list.ts` and `server/service-page/files.ts`.
import { serviceName } from './catalog.js';
import { inTimeOrder } from './service-sort.js';
import {
	WORSHIP_SERVICES,
	receivedLabel,
	type FileTarget,
	type Parsed,
	type WorshipFile
} from './worship.js';

/** One file with what a leader needs beside it. */
export interface ListFile extends WorshipFile {
	/** The date it is filed under. */
	sunday: string;
	/** A special or added service's own name when the file was given to one; '' otherwise. */
	serviceTitle: string;
	/** How it was read ("12 items read by AI, check them"); null when it was not read into items. */
	read: string | null;
	/** Its words were read, even if no items were. */
	words: boolean;
	/** Who pressed "Looks right" since it was last read. */
	checkedBy: string | null;
	/** The early warning is about this file: it offers "Looks right". */
	alert: boolean;
	updatedAt: string;
	updatedBy: string;
}

/** How a file was read, in words; null when it was not read into items or rows. */
export function readWords(parsed: Parsed | null | undefined): string | null {
	if (!parsed) return null;
	if (parsed.type === 'order')
		return parsed.readBy === 'ai'
			? `${parsed.items.length} items read by AI, check them`
			: `${parsed.items.length} items read`;
	return `${parsed.rows.length} rows read`;
}

const size = (n: number) =>
	n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;

/** The line under a file: its size, when it came, how it was read, who changed or looked at it. */
export function fileDetail(f: ListFile): string {
	return [
		f.status === 'archived' ? 'Archived' : '',
		`${size(f.bytes)}, received ${receivedLabel(f.receivedAt)}`,
		f.read ?? (f.words ? 'Words read, no items' : 'Not read: the page shows the file'),
		f.updatedBy && f.updatedBy !== 'Import' ? `Changed by ${f.updatedBy}` : '',
		f.checkedBy ? `Looked at by ${f.checkedBy}` : ''
	]
		.filter(Boolean)
		.join('. ');
}

/**
 * "Service" on a date when a file is moved or added: the usual two in time order, then that date's
 * special and added services, and the one the file already has there (it may have gone from the
 * date since).
 */
export function serviceChoices(
	date: string,
	targets: readonly FileTarget[],
	current?: { target: string; serviceTitle: string; sunday: string } | null
): { value: string; label: string }[] {
	const all = [
		...inTimeOrder(WORSHIP_SERVICES, date).map((s) => ({
			value: s as string,
			label: serviceName(s)
		})),
		...targets.filter((s) => s.date === date).map((s) => ({ value: s.key, label: s.title }))
	];
	return current?.target && current.sunday === date && !all.some((o) => o.value === current.target)
		? [...all, { value: current.target, label: current.serviceTitle }]
		: all;
}

/** What Switches holds for the worship rows; each part is null for a person who may not use it. */
export interface WorshipSwitchesData {
	ai: import('./server/worship-ai.js').WorshipAiState | null;
	pco: import('./server/planning-center.js').PcoState | null;
	/** May read every file again and fix files on a date with no service (worship.manage). */
	manage: { targets: FileTarget[]; noService: ListFile[] } | null;
}
