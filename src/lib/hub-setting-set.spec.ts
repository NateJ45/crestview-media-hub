import { describe, expect, it } from 'vitest';
import { HUB_SETTINGS_DEFAULTS } from './hub-settings.js';
import {
	applySetting,
	isSettingKey,
	settingCap,
	settingLabel,
	settingValue,
	SETTING_SPECS
} from './hub-setting-set.js';

const base = { ...HUB_SETTINGS_DEFAULTS, liveEmbedUrl: 'https://example.org/embed' };

describe('one Hub setting at a time', () => {
	it('knows every key the page can post, and nothing else', () => {
		expect(isSettingKey('teamChat')).toBe(true);
		expect(isSettingKey('checked.desk')).toBe(true);
		expect(isSettingKey('checked.nope')).toBe(false);
		expect(isSettingKey('note')).toBe(false);
		expect(isSettingKey('__proto__')).toBe(false);
		expect(isSettingKey(undefined)).toBe(false);
	});

	it('keeps the leaders-only and rota switches behind their capability', () => {
		for (const k of ['teamChat', 'chatAi', 'youthAccount', 'teamFocus', 'bandRota'] as const)
			expect(settingCap(k)).toBe('settings.safeguarding');
		expect(settingCap('coverCascade')).toBe('rota.edit');
		expect(settingCap('coverCascadeHours')).toBe('rota.edit');
		expect(settingCap('liveEmbedUrl')).toBeUndefined();
		expect(settingCap('checked.desk')).toBeUndefined();
	});

	it('turns one switch on and leaves the rest as saved', () => {
		const r = applySetting(base, 'teamFocus', settingValue(base, 'teamFocus') === '1' ? '0' : '1');
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.settings.teamFocus).toBe(!base.teamFocus);
		expect({ ...r.settings, teamFocus: base.teamFocus }).toEqual(base);
		expect(r.message).toMatch(/^Team focus is (on|off)\.$/);
	});

	it('ticks a booth mark', () => {
		const r = applySetting(base, 'checked.desk', '1');
		expect(r.ok && r.settings.checked.desk).toBe(true);
		expect(r.ok && r.message).toBe('Sound desk trainer: checked.');
	});

	it('refuses a bad number with the validator words, and changes nothing', () => {
		const r = applySetting(base, 'coverCascadeHours', '99');
		expect(r.ok).toBe(false);
		const blank = applySetting(base, 'chatAiPersonLimit', '');
		expect(blank.ok).toBe(false);
	});

	it('refuses a link that is not a web address', () => {
		const r = applySetting(base, 'liveEmbedUrl', 'javascript:alert(1)');
		expect(r.ok).toBe(false);
	});

	it('reads names with commas and round-trips them', () => {
		const r = applySetting(base, 'creativeLeads', 'Sam, Pat');
		expect(r.ok && r.settings.creativeLeads).toEqual(['Sam', 'Pat']);
		if (r.ok) expect(settingValue(r.settings, 'creativeLeads')).toBe('Sam, Pat');
	});

	it('refuses a switch value that is not on or off', () => {
		expect(applySetting(base, 'teamChat', 'yes').ok).toBe(false);
	});

	it('gives every key a label', () => {
		for (const k of Object.keys(SETTING_SPECS))
			expect(settingLabel(k as keyof typeof SETTING_SPECS)).toBeTruthy();
	});
});
