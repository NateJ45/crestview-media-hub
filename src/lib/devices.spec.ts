import { describe, expect, it } from 'vitest';
import { deviceName } from './devices';

describe('deviceName', () => {
	it('names the browser and the kind of device', () => {
		expect(
			deviceName(
				'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
			)
		).toBe('Chrome on Windows');
		expect(
			deviceName(
				'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
			)
		).toBe('Safari on iPhone');
		expect(
			deviceName(
				'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Edg/130.0'
			)
		).toBe('Edge on Windows');
		expect(deviceName('Mozilla/5.0 (Android 14; Mobile; rv:130.0) Gecko/130.0 Firefox/130.0')).toBe(
			'Firefox on Android'
		);
	});
	it('falls back to plain words', () => {
		expect(deviceName(null)).toBe('A browser');
		expect(deviceName('curl/8.0')).toBe('A browser');
	});
});
