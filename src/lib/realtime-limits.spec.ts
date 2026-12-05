// The live sidecar's socket caps (workers/realtime/src/limits.ts): how many screens one room and
// one network may keep open. The room calls this before accepting a socket.
import { describe, expect, it } from 'vitest';
import {
	MAX_SOCKETS,
	MAX_SOCKETS_PER_IP,
	admit,
	ipTag
} from '../../workers/realtime/src/limits.js';

describe('sidecar socket caps', () => {
	it('lets screens in under both caps', () => {
		expect(admit(0, 0)).toBe(true);
		expect(admit(MAX_SOCKETS - 1, MAX_SOCKETS_PER_IP - 1)).toBe(true);
	});

	it('refuses a socket once the room or one network is full', () => {
		expect(admit(MAX_SOCKETS, 0)).toBe(false);
		expect(admit(10, MAX_SOCKETS_PER_IP)).toBe(false);
	});

	it('leaves room for a busy church network but well under the runtime limit', () => {
		expect(MAX_SOCKETS_PER_IP).toBeGreaterThanOrEqual(40);
		expect(MAX_SOCKETS).toBeLessThan(32_768);
		expect(MAX_SOCKETS).toBeGreaterThan(MAX_SOCKETS_PER_IP);
	});

	it('tags a socket by network, never by the raw address in full', async () => {
		const a = await ipTag('203.0.113.7');
		expect(a).toMatch(/^ip:[0-9a-f]{16}$/);
		expect(a).not.toContain('203.0.113.7');
		expect(await ipTag('203.0.113.7')).toBe(a);
		expect(await ipTag('203.0.113.8')).not.toBe(a);
		expect(await ipTag(null)).toBe('ip:unknown');
	});
});
