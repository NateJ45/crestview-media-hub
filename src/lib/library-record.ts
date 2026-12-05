// "Record of changes": the dated list of documents, notes and faults about one room or one
// piece of gear, newest first. Pure. docs/REFERENCE.md "Document library".
import { datedWords, libraryHref, LIBRARY_KIND_WORDS, LIBRARY_STATUS_WORDS } from './library.js';
import type { LibraryCard } from './library.js';
import { FAULT_STATE_WORDS, type FaultState } from './faults.js';

export interface RecordEntry {
	key: string;
	/** yyyy, yyyy-mm or yyyy-mm-dd, for the order. */
	date: string;
	when: string;
	kind: 'document' | 'note' | 'fault';
	/** A key in #lib/semantics.ts. */
	sem: string;
	title: string;
	meta: string;
	href?: string;
}

export interface RecordFault {
	id: string;
	gearId: string | null;
	gearName: string | null;
	what: string;
	happenedAt: string;
	state: FaultState;
	/** Left out for anyone who may not see who reported it. */
	person?: string;
}

export function recordEntries(docs: LibraryCard[], faults: RecordFault[]): RecordEntry[] {
	// A manual is reference, not something that happened. Undated papers go last.
	const happened = docs.filter((d) => d.kind !== 'manual');
	const fromDocs = happened.map((d): RecordEntry => {
		const date = d.dated;
		// A document with no file and no link is a note somebody wrote down.
		const note = !d.file && !d.link;
		return {
			key: `doc:${d.id}`,
			date,
			when: datedWords(date),
			kind: note ? 'note' : 'document',
			sem: `lib-${d.kind}`,
			title: d.title,
			meta: [
				note ? 'Note' : LIBRARY_KIND_WORDS[d.kind],
				d.status === 'current' ? '' : LIBRARY_STATUS_WORDS[d.status],
				d.source ? `from ${d.source}` : ''
			]
				.filter(Boolean)
				.join(' · '),
			href: libraryHref(d.id)
		};
	});
	const fromFaults = faults.map((f): RecordEntry => {
		const date = f.happenedAt.slice(0, 10);
		return {
			key: `fault:${f.id}`,
			date,
			when: datedWords(date),
			kind: 'fault',
			sem: 'faults',
			title: f.what,
			meta: [
				'Fault',
				FAULT_STATE_WORDS[f.state],
				f.gearName ?? '',
				f.person ? `reported by ${f.person}` : ''
			]
				.filter(Boolean)
				.join(' · '),
			href: f.gearId ? `/my/gear/${f.gearId}` : undefined
		};
	});
	return [...fromDocs, ...fromFaults].sort(
		(a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title)
	);
}
