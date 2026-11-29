import { describe, expect, it } from 'vitest';
import { systemLamps } from './console-systems';

describe('systemLamps', () => {
	const base = {
		sync: 'ok' as const,
		syncedWords: '3 minutes ago',
		next: { date: '2026-12-06', needed: 6, filled: 4, open: 2 },
		day: 'Dec 6',
		confirm: { confirmed: 2, notYet: 3, cant: 0 }
	};
	it('lights each lamp from the numbers the page has, amber for worth a look', () => {
		const [sync, cover, confirm] = systemLamps(base);
		expect(sync).toMatchObject({ tone: 'ok', readout: 'Up to date', words: '3 minutes ago' });
		expect(cover).toMatchObject({ tone: 'warn', readout: '4/6', words: '2 open' });
		expect(cover.gauge).toEqual({ value: 4, max: 6 });
		expect(cover.href).toBe('/admin/schedule#week-2026-12-06');
		// Not yet is calm: neutral, never amber or red.
		expect(confirm).toMatchObject({ tone: 'quiet', readout: '2/5', words: '3 not yet' });
	});
	it('goes green when everything is covered and answered, amber on a cannot', () => {
		const full = systemLamps({
			...base,
			next: { date: '2026-12-06', needed: 6, filled: 6, open: 0 },
			confirm: { confirmed: 5, notYet: 0, cant: 0 }
		});
		expect(full[1]).toMatchObject({ tone: 'ok', words: 'Every job filled' });
		expect(full[2]).toMatchObject({ tone: 'ok', words: 'Everyone has answered' });
		const cant = systemLamps({ ...base, confirm: { confirmed: 2, notYet: 0, cant: 1 } });
		expect(cant[2]).toMatchObject({
			tone: 'warn',
			words: "Everyone has answered, 1 can't make it"
		});
	});
	it('says so when the copy is missing or the live link is down, and when nothing is coming', () => {
		expect(systemLamps({ ...base, sync: 'empty' })[0]).toMatchObject({
			tone: 'warn',
			readout: 'No copy'
		});
		expect(systemLamps({ ...base, sync: 'offline' })[0].readout).toBe('Offline');
		const none = systemLamps({ ...base, next: null, confirm: null });
		expect(none[1]).toMatchObject({ tone: 'quiet', readout: 'None', gauge: null, href: null });
		expect(none[2].readout).toBe('None');
	});
});
