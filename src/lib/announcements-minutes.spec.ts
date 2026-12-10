import { describe, expect, it } from 'vitest';
import { readAnnouncementMeta } from '#lib/announcements.js';
import { announcementMeta, checkAnnouncement } from '#lib/server/announcements.js';
import { minutesHero } from '#lib/server/email-hero.js';

const base = { title: 'Meeting', body: 'x', audience: 'all', pinUntil: '' };

describe('minutes posts', () => {
	it('keeps a good meeting date and drops anything else', () => {
		expect(readAnnouncementMeta({ audience: 'all', minutes: '2026-12-07' }).minutes).toBe(
			'2026-12-07'
		);
		expect(readAnnouncementMeta({ audience: 'all', minutes: 'tomorrow' }).minutes).toBeUndefined();
		expect(readAnnouncementMeta({ audience: 'all' }).minutes).toBeUndefined();
	});
	it('saves the date in the meta only when there is one, and checks its shape', () => {
		expect(announcementMeta({ ...base, minutes: '2026-12-07' }).minutes).toBe('2026-12-07');
		expect('minutes' in announcementMeta({ ...base, minutes: '' })).toBe(false);
		expect(checkAnnouncement({ ...base, minutes: '7 Dec' }, '2026-12-09')?.field).toBe('minutes');
		expect(checkAnnouncement({ ...base, minutes: '2026-12-07' }, '2026-12-09')).toBeNull();
	});
	it('has an email banner for the minutes drawing', () => {
		expect(minutesHero('https://hub.example')?.src).toBe(
			'https://hub.example/email/news-minutes.png'
		);
		expect(minutesHero('')).toBeNull();
	});
});
