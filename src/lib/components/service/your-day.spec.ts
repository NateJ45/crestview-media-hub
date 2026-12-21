// The top of the service page, drawn (YourDay.svelte): a guardian looking at a child's hub reads
// "They", never "You", from the first paint, before Your part has streamed in. Placeholder names.
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { ServiceHeader } from '#lib/service-page.js';
import YourDay from './YourDay.svelte';

const header = (o: Partial<ServiceHeader> = {}): ServiceHeader => ({
	date: '2026-12-27',
	title: 'Sunday, December 27',
	line: '',
	prev: null,
	next: null,
	days: [],
	you: [],
	youMore: 0,
	nextOn: '2027-01-03',
	member: true,
	...o
});
const draw = (h: ServiceHeader) =>
	render(YourDay, { props: { header: h, today: '2026-12-20', part: null, onpart: () => {} } }).body;

describe('Your day, drawn', () => {
	it('says "You are next on" to the person themself', () => {
		expect(draw(header())).toMatch(/You are next on/);
	});
	it('says "They are next on" to a guardian, before Your part is in', () => {
		const body = draw(header({ acting: true }));
		expect(body).toMatch(/They are next on/);
		expect(body).not.toMatch(/You are next on/);
		expect(body).toMatch(/They&#39;re not on this day|They're not on this day/);
	});
});
