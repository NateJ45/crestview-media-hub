// The install words, for the device in the hand: a phone is never told about a computer.
import { render } from 'svelte/server';
import { afterEach, describe, expect, it } from 'vitest';
import { device } from '#lib/install.svelte.js';
import InstallSteps from './InstallSteps.svelte';

const words = (
	set: Partial<Pick<typeof device, 'platform' | 'by' | 'hasPrompt' | 'standalone'>>
) => {
	Object.assign(device, {
		ready: true,
		platform: 'other',
		by: 'computer',
		hasPrompt: false,
		standalone: false,
		...set
	});
	return render(InstallSteps)
		.body.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ');
};

afterEach(() => {
	device.ready = false;
});

describe('install words', () => {
	it('sends a phone to its own menu, and never names a computer', () => {
		const phone = words({ by: 'phone' });
		expect(phone).toContain("In the browser's menu");
		expect(phone).not.toMatch(/computer|address bar/i);
		expect(words({ platform: 'ios' })).not.toMatch(/computer|address bar/i);
	});

	it('says Install on a computer and Add to home screen on a phone', () => {
		expect(words({ hasPrompt: true })).toContain('Install on this computer');
		const phone = words({ hasPrompt: true, platform: 'android', by: 'phone' });
		expect(phone).toContain('Add to home screen');
		expect(phone).not.toContain('computer');
	});

	it('tells a Mac in Safari where it is', () => {
		expect(words({ by: 'mac-safari' })).toContain('Add to Dock');
	});

	it('says so when the hub is already there', () => {
		expect(words({ standalone: true })).toContain('The hub is on this device');
	});
});
