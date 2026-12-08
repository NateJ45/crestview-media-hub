import { describe, expect, it } from 'vitest';
import { oldAddressMove } from './old-address.js';

const OLD = 'https://hub.example.workers.dev';
const NEW = 'https://media.example.org';

describe('oldAddressMove', () => {
	it('moves a page on the old workers.dev host to the same place on the canonical host', () => {
		expect(oldAddressMove(new URL(OLD + '/creative?x=1#gallery'), NEW + '/creative')).toBe(
			NEW + '/creative?x=1#gallery'
		);
		expect(oldAddressMove(new URL(OLD + '/'), NEW + '/')).toBe(NEW + '/');
	});
	it('stays on the canonical host, localhost and previews', () => {
		expect(oldAddressMove(new URL(NEW + '/'), NEW + '/')).toBeNull();
		expect(oldAddressMove(new URL('http://localhost:5173/'), NEW + '/')).toBeNull();
		expect(oldAddressMove(new URL('http://127.0.0.1:5393/'), NEW + '/')).toBeNull();
	});
	it('never moves without a usable https canonical, or to another workers.dev host', () => {
		expect(oldAddressMove(new URL(OLD + '/'), null)).toBeNull();
		expect(oldAddressMove(new URL(OLD + '/'), 'not a url')).toBeNull();
		expect(oldAddressMove(new URL(OLD + '/'), 'http://media.example.org/')).toBeNull();
		expect(oldAddressMove(new URL(OLD + '/'), 'https://other.example.workers.dev/')).toBeNull();
		expect(oldAddressMove(new URL(OLD + '/'), OLD + '/')).toBeNull();
	});
});
