import { describe, expect, it } from 'vitest';
import { backupWhen, systemLamps } from './console-systems';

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
		expect(cover.href).toBe('/my/schedule?edit=1#week-2026-12-06');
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
			tone: 'quiet',
			readout: 'No rota'
		});
		// A late five-minute check is not a stale rota: every write refreshes screens itself.
		expect(systemLamps({ ...base, sync: 'stale' })[0]).toMatchObject({
			tone: 'ok',
			readout: 'Up to date'
		});
		expect(systemLamps({ ...base, sync: 'offline' })[0].readout).toBe('Offline');
		const none = systemLamps({ ...base, next: null, confirm: null });
		expect(none[1]).toMatchObject({ tone: 'quiet', readout: 'None', gauge: null, href: null });
		expect(none[2].readout).toBe('None');
	});
});

describe('the backup lamp', () => {
	const now = new Date('2026-11-29T16:00:00Z');
	const base = { sync: 'ok' as const, syncedWords: '', next: null, day: '', confirm: null, now };
	const lamp = (state: 'ok' | 'failed' | 'late' | 'none', lastOk: string | null, gone = 0) =>
		systemLamps({ ...base, backup: { state, lastOk, gone } })[3];

	it('says when the last one was, on the church clock', () => {
		expect(backupWhen('2026-11-29T08:10:00Z', now)).toBe('today 3:10 am');
		expect(backupWhen('2026-11-28T08:10:00Z', now)).toBe('yesterday 3:10 am');
		expect(backupWhen('2026-11-21T08:10:00Z', now)).toBe('Nov 21, 3:10 am');
		expect(lamp('ok', '2026-11-29T08:10:00Z')).toMatchObject({
			tone: 'ok',
			readout: 'Saved',
			words: 'Last backup: today 3:10 am'
		});
	});
	it('is amber, never red, when it failed, is overdue or files went missing', () => {
		expect(lamp('failed', null)).toMatchObject({ tone: 'warn', words: 'Backup failed' });
		expect(lamp('failed', '2026-11-28T08:10:00Z').words).toBe(
			'Backup failed. Last good: yesterday 3:10 am'
		);
		expect(lamp('late', '2026-11-21T08:10:00Z')).toMatchObject({
			tone: 'warn',
			readout: 'Overdue'
		});
		expect(lamp('ok', '2026-11-29T08:10:00Z', 2)).toMatchObject({
			tone: 'warn',
			readout: 'Check',
			words: 'Last backup: today 3:10 am, 2 files missing'
		});
		expect(lamp('none', null)).toMatchObject({ tone: 'quiet', readout: 'None yet' });
	});
	it('is left out when no backup state is given', () => {
		expect(systemLamps(base)).toHaveLength(3);
	});
});
