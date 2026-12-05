// The one-line summary of a guide's Page details (section, jobs, who to ask), for the button
// that opens the details drawer on the focused writing screen.
import { AREAS, JOBS } from './types.js';

/** Page details in one quiet line, for the button that opens the drawer. */
export function detailsLine(d: { area: string; jobs: string[]; ask: string }): string {
	const parts: string[] = [];
	const area = AREAS.find((a) => a.id === d.area)?.label;
	if (area) parts.push(`In ${area}`);
	const jobs = JOBS.filter((j) => d.jobs.includes(j.id)).map((j) => j.label);
	if (jobs.length) parts.push(`for ${jobs.join(', ')}`);
	// People often type "Ask Jordan." into the field: say "Ask" once and drop the full stop.
	const who = d.ask
		.trim()
		.replace(/^ask\s+/i, '')
		.replace(/\.$/, '');
	if (who) parts.push(`ask ${who}`);
	if (parts.length) parts[0] = parts[0][0].toUpperCase() + parts[0].slice(1);
	return parts.length ? parts.join(' · ') : 'Section, jobs, search words, who to ask';
}
