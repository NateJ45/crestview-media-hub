import { describe, expect, it } from 'vitest';
import { allowedOrigins, normalizeOrigin, oldAddressRedirect, publicOrigin } from './origin.js';

describe('normalizeOrigin', () => {
	it('keeps only the origin', () => {
		expect(normalizeOrigin('https://media.example.org/my?x=1')).toBe('https://media.example.org');
		expect(normalizeOrigin(' https://media.example.org/ ')).toBe('https://media.example.org');
	});
	it('rejects blanks, junk and other schemes', () => {
		expect(normalizeOrigin('')).toBeNull();
		expect(normalizeOrigin(undefined)).toBeNull();
		expect(normalizeOrigin('media.example.org')).toBeNull();
		expect(normalizeOrigin('javascript:alert(1)')).toBeNull();
	});
});

describe('publicOrigin', () => {
	it('uses the setting, without a trailing slash', () => {
		const env = { PUBLIC_ORIGIN: 'https://hub.example.workers.dev/' };
		expect(publicOrigin(env, 'https://other.test/page')).toBe('https://hub.example.workers.dev');
	});
	it('falls back to the request origin when unset', () => {
		expect(publicOrigin({}, new URL('http://localhost:5173/my?x=1'))).toBe('http://localhost:5173');
		expect(publicOrigin({ PUBLIC_ORIGIN: '' }, 'https://preview.test/a')).toBe(
			'https://preview.test'
		);
	});
	it('is empty when nothing is known', () => {
		expect(publicOrigin({})).toBe('');
	});
});

describe('allowedOrigins', () => {
	it('lists the public origin first, then the extras, once each', () => {
		expect(
			allowedOrigins({
				PUBLIC_ORIGIN: 'https://media.example.org',
				EXTRA_ORIGINS: 'https://old.example.workers.dev/, https://media.example.org ,nonsense,'
			})
		).toEqual(['https://media.example.org', 'https://old.example.workers.dev']);
	});
	it('is empty when nothing is set', () => {
		expect(allowedOrigins({})).toEqual([]);
	});
});

describe('oldAddressRedirect', () => {
	const env = {
		PUBLIC_ORIGIN: 'https://media.example.org',
		EXTRA_ORIGINS: 'https://old.example.workers.dev'
	};
	const go = (u: string, m = 'GET') => oldAddressRedirect(env, new URL(u), m);
	it('sends GET and HEAD on the old address to the same place on the new one', () => {
		expect(go('https://old.example.workers.dev/my/schedule?who=me')).toBe(
			'https://media.example.org/my/schedule?who=me'
		);
		expect(go('https://old.example.workers.dev/', 'HEAD')).toBe('https://media.example.org/');
		expect(go('https://old.example.workers.dev/go/confirm/abc')).toBe(
			'https://media.example.org/go/confirm/abc'
		);
	});
	it('leaves the new address, other hosts, writes and /api alone', () => {
		expect(go('https://media.example.org/my')).toBeNull();
		expect(go('http://localhost:5173/my')).toBeNull();
		expect(go('https://preview.example.workers.dev/')).toBeNull();
		expect(go('https://old.example.workers.dev/sign-in', 'POST')).toBeNull();
		expect(go('https://old.example.workers.dev/api/companion')).toBeNull();
		expect(go('https://old.example.workers.dev/api')).toBeNull();
	});
	it('does nothing without a public address', () => {
		expect(
			oldAddressRedirect(
				{ EXTRA_ORIGINS: env.EXTRA_ORIGINS },
				new URL('https://old.example.workers.dev/'),
				'GET'
			)
		).toBeNull();
	});
});
