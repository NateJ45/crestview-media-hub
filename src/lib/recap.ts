// The Sunday recap (docs/REFERENCE.md "Sunday recap"): its shape, the team news words and one person's own
// part. Pure. The team words carry first names, counts and fault states only: never thanks
// (private), never who has not confirmed, never who reported a fault.
import { serviceName, jobName } from './catalog.js';
import { plural } from './format.js';
import { reasonInfo } from './thanks.js';
import { longDate } from './team.js';
import { FAULT_STATE_WORDS, type FaultState } from './faults.js';
import { streamLine, type StreamSummary } from './booth.js';

/** What the Live Sunday run says about the day, when there is one. */
export interface LiveRun {
	/** One line: how the run went. */
	summary: string;
	timeline: { at: string; label: string }[];
	/** The show report's own lines. */
	report: string[];
	/** The show report's own "next time" points. */
	nextTime: string[];
}

export interface RecapPerson {
	/** Rota name (the key); shown by first name. */
	person: string;
	jobs: { role: string; service: string }[];
	confirmed: boolean;
}

export interface RecapChecklist {
	person: string;
	service: string;
	role: string;
	done: number;
	total: number;
}

export interface RecapData {
	date: string;
	served: RecapPerson[];
	checklists: RecapChecklist[];
	faults: { what: string; state: FaultState; stopping: boolean }[];
	live: LiveRun | null;
	/** Counted at generation; the live list is read for the screens. */
	thanks: number;
	/** At most two, only from the show report's own words. */
	nextTime: string[];
	/**
	 * The stream from OBS's timeline (booth bridge, #lib/booth.ts): minutes, starts and dropped
	 * frames, counts only. Absent on older recaps and when OBS was not linked or never streamed.
	 */
	stream?: StreamSummary | null;
}

export const firstName = (rota: string): string => rota.trim().split(/\s+/)[0] ?? '';

export const nextTimeFrom = (live: LiveRun | null): string[] =>
	(live?.nextTime ?? [])
		.map((s) => s.trim())
		.filter(Boolean)
		.slice(0, 2);

export function checklistTotals(list: readonly RecapChecklist[]) {
	return {
		lists: list.length,
		complete: list.filter((c) => c.total > 0 && c.done >= c.total).length,
		done: list.reduce((n, c) => n + Math.min(c.done, c.total), 0),
		total: list.reduce((n, c) => n + c.total, 0)
	};
}

export const confirmedCount = (d: RecapData): number => d.served.filter((p) => p.confirmed).length;

/** The starting words for the team news item; the coordinator can change every one of them. */
export function recapWords(d: RecapData, viewers: number | null, stream = ''): string {
	const names = d.served.map((p) => firstName(p.person));
	const t = checklistTotals(d.checklists);
	const out: string[] = [`Thank you to everyone who served on ${longDate(d.date)}.`];
	if (names.length) out.push(`**Served:** ${names.join(', ')}`);
	if (t.total) out.push(`**Checklists:** ${t.done} of ${plural(t.total, 'step')} ticked.`);
	if (d.faults.length)
		out.push(
			`**Gear and faults:**\n\n${d.faults
				.map((f) => `- ${f.what} (${FAULT_STATE_WORDS[f.state].toLowerCase()})`)
				.join('\n')}`
		);
	if (d.live?.summary) out.push(`**The service:** ${d.live.summary}`);
	if (d.stream) out.push(`**The stream:** ${streamLine(d.stream)}`);
	if (stream) out.push(`**Watching the livestream:** ${stream}`);
	if (viewers !== null) out.push(`**Watching online:** about ${viewers}.`);
	if (d.nextTime.length)
		out.push(`**Next time:**\n\n${d.nextTime.map((n) => `- ${n}`).join('\n')}`);
	return out.join('\n\n');
}

export interface OwnPart {
	date: string;
	jobs: { role: string; service: string }[];
	wentWell: string[];
	thanks: { reason: string; label: string; note: string }[];
}

/** One volunteer's own part: their jobs, what went well for them and their own thanks. */
export function ownPart(
	d: RecapData,
	person: string,
	thanks: readonly { to: string; reason: string; note: string }[]
): OwnPart | null {
	const me = d.served.find((p) => p.person === person);
	if (!me) return null;
	const well = [
		`You served: ${me.jobs.map((j) => `${jobName(j.role)}, ${serviceName(j.service)}`).join('; ')}.`
	];
	if (me.confirmed) well.push('You said you would be there, so nobody had to wonder.');
	for (const c of d.checklists) {
		if (c.person !== person || !c.total) continue;
		if (c.done >= c.total) well.push(`Your ${jobName(c.role)} checklist was complete.`);
		else if (c.done > 0)
			well.push(
				`You ticked ${c.done} of ${plural(c.total, 'step')} on your ${jobName(c.role)} checklist.`
			);
	}
	return {
		date: d.date,
		jobs: me.jobs,
		wentWell: well,
		thanks: thanks
			.filter((t) => t.to === person)
			.map((t) => ({ reason: t.reason, label: reasonInfo(t.reason).label, note: t.note }))
	};
}

export function readRecapData(json: string): RecapData | null {
	try {
		const v = JSON.parse(json) as RecapData;
		return v && typeof v.date === 'string' && Array.isArray(v.served) ? v : null;
	} catch {
		return null;
	}
}
