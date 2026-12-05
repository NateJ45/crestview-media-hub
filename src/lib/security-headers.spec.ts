import { describe, expect, it } from 'vitest';
import { PERMISSIONS_POLICY, securityHeaders, wantsHsts } from './security-headers.js';
import { createHash } from 'node:crypto';
import { SVELTE_REPLAY_HASH, cspDirectives, realtimeUrlFrom, socketOrigin } from './csp.js';

const live = new URL('https://hub.example.workers.dev/sign-in');

describe('securityHeaders', () => {
	it('sets the basic headers on a bare response', () => {
		const h = new Headers();
		securityHeaders(h, live);
		expect(h.get('x-content-type-options')).toBe('nosniff');
		expect(h.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
		expect(h.get('x-frame-options')).toBe('SAMEORIGIN');
		expect(h.get('cross-origin-opener-policy')).toBe('same-origin');
		expect(h.get('permissions-policy')).toBe(PERMISSIONS_POLICY);
		expect(h.get('content-security-policy')).toBe("frame-ancestors 'self'");
		expect(h.get('strict-transport-security')).toBe('max-age=31536000; includeSubDomains');
		expect(h.has('reporting-endpoints')).toBe(false);
	});

	it('never overrides what a route set itself', () => {
		const sandbox = "sandbox; default-src 'none'; style-src 'unsafe-inline'";
		const h = new Headers({
			'content-security-policy': sandbox,
			'referrer-policy': 'same-origin',
			'x-content-type-options': 'nosniff'
		});
		securityHeaders(h, live);
		expect(h.get('content-security-policy')).toBe(sandbox);
		expect(h.get('referrer-policy')).toBe('same-origin');
		// Set once, not appended twice.
		expect(h.get('x-content-type-options')).toBe('nosniff');
	});

	it('leaves the features the hub uses alone', () => {
		for (const used of ['fullscreen', 'clipboard', 'screen-wake-lock', 'publickey', 'web-share'])
			expect(PERMISSIONS_POLICY).not.toContain(used);
		expect(PERMISSIONS_POLICY).toContain('camera=(self)');
		expect(PERMISSIONS_POLICY).toContain('microphone=(self)');
		expect(PERMISSIONS_POLICY).toContain('geolocation=()');
	});
});

describe('wantsHsts', () => {
	it('only on HTTPS away from the local machine', () => {
		expect(wantsHsts(live)).toBe(true);
		expect(wantsHsts(new URL('http://hub.example.workers.dev/'))).toBe(false);
		expect(wantsHsts(new URL('https://localhost:5173/'))).toBe(false);
		expect(wantsHsts(new URL('https://127.0.0.1/'))).toBe(false);
		expect(wantsHsts(new URL('https://[::1]/'))).toBe(false);
		expect(wantsHsts(new URL('https://hub.localhost/'))).toBe(false);
		const h = new Headers();
		securityHeaders(h, new URL('http://127.0.0.1:5393/'));
		expect(h.has('strict-transport-security')).toBe(false);
	});
});

describe('cspDirectives', () => {
	it('reads the socket host from wrangler.jsonc text', () => {
		const text = `{
			// a comment
			"vars": { "REALTIME_URL": "wss://realtime.example.workers.dev/ws" }
		}`;
		expect(realtimeUrlFrom(text)).toBe('wss://realtime.example.workers.dev/ws');
		expect(realtimeUrlFrom('{}')).toBeUndefined();
		expect(socketOrigin('wss://realtime.example.workers.dev/ws')).toBe(
			'wss://realtime.example.workers.dev'
		);
		expect(socketOrigin('https://not-a-socket.example')).toBeNull();
		expect(socketOrigin('nonsense')).toBeNull();
	});

	it('allows the sidecar, analytics and Turnstile, and reports', () => {
		const d = cspDirectives('wss://realtime.example.workers.dev/ws');
		expect(d['connect-src']).toContain('wss://realtime.example.workers.dev');
		expect(d['connect-src']).toContain('https://cloudflareinsights.com');
		expect(d['script-src']).toContain('https://static.cloudflareinsights.com');
		expect(d['script-src']).toContain('https://challenges.cloudflare.com');
		expect(d['frame-src']).toContain('https://challenges.cloudflare.com');
		expect(d['script-src']).not.toContain('unsafe-inline');
		expect(d['script-src']).not.toContain('unsafe-eval');
		expect(d['object-src']).toEqual(['none']);
		// The one fixed handler Svelte writes on images, and nothing wider.
		expect(SVELTE_REPLAY_HASH).toBe(
			'sha256-' + createHash('sha256').update('this.__e=event').digest('base64')
		);
		expect(d['script-src']).toContain(SVELTE_REPLAY_HASH);
		expect(d['report-uri']).toEqual(['/csp-report']);
		// report-to would make Chrome drop report-uri (see csp.ts).
		expect(d['report-to']).toBeUndefined();
		expect(cspDirectives()['connect-src']).not.toContain('wss:');
	});
});
