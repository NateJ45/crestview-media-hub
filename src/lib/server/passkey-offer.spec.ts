// The passkey offer on My Sundays over the real migrations (node:sqlite): offered only to
// someone with no passkey, never on a shared session, and "Not now" keeps it away 30 days,
// per person.
import { beforeEach, describe, expect, it } from 'vitest';
import { PASSKEY_LATER_DAYS, offerPasskey } from '#lib/passkey-offer.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { isHomeMarkKey } from './home-marks';
import { passkeyLater, passkeyOfferFor } from './passkey-offer';

const NOW = new Date('2026-12-06T15:00:00Z');
const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000);

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	for (const id of ['u-pat', 'u-sam']) {
		await db
			.prepare(
				`INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt)
				 VALUES (?, ?, ?, 1, ?, ?)`
			)
			.bind(id, id, `${id}@example.com`, NOW.toISOString(), NOW.toISOString())
			.run();
	}
});

const pat = { userId: 'u-pat', person: 'Pat', shared: false };

describe('the rule', () => {
	it('offers with no passkey, no mark and a session of their own', () => {
		expect(offerPasskey({ shared: false, passkeys: 0, laterAt: null, now: NOW })).toBe(true);
	});
	it('never offers on a shared session or to someone who has one', () => {
		expect(offerPasskey({ shared: true, passkeys: 0, laterAt: null, now: NOW })).toBe(false);
		expect(offerPasskey({ shared: false, passkeys: 1, laterAt: null, now: NOW })).toBe(false);
	});
	it('stays away for 30 days after Not now, then comes back', () => {
		const laterAt = NOW.toISOString();
		const at = (n: number) => offerPasskey({ shared: false, passkeys: 0, laterAt, now: days(n) });
		expect(at(0)).toBe(false);
		expect(at(PASSKEY_LATER_DAYS - 1)).toBe(false);
		expect(at(PASSKEY_LATER_DAYS)).toBe(true);
	});
	it('reads a spoiled mark as no mark', () => {
		expect(offerPasskey({ shared: false, passkeys: 0, laterAt: 'soon', now: NOW })).toBe(true);
	});
});

describe('in the hub', () => {
	it('offers to someone new, and not on a shared computer', async () => {
		expect(await passkeyOfferFor(db, pat, NOW)).toBe(true);
		expect(await passkeyOfferFor(db, { ...pat, shared: true }, NOW)).toBe(false);
		expect(await passkeyOfferFor(db, { ...pat, userId: undefined }, NOW)).toBe(false);
	});

	it('stops once they have a passkey', async () => {
		await db
			.prepare(
				`INSERT INTO passkey (id, publicKey, userId, credentialID, counter, deviceType, backedUp)
				 VALUES ('k1', 'placeholder', 'u-pat', 'c1', 0, 'singleDevice', 0)`
			)
			.run();
		expect(await passkeyOfferFor(db, pat, NOW)).toBe(false);
		expect(await passkeyOfferFor(db, { userId: 'u-sam', person: 'Sam', shared: false }, NOW)).toBe(
			true
		);
	});

	it('remembers Not now per person for 30 days', async () => {
		expect(isHomeMarkKey('passkey-later')).toBe(true);
		await passkeyLater(db, 'Pat', NOW);
		expect(await passkeyOfferFor(db, pat, days(1))).toBe(false);
		expect(await passkeyOfferFor(db, pat, days(29))).toBe(false);
		expect(await passkeyOfferFor(db, pat, days(30))).toBe(true);
		// Sam never said it.
		expect(await passkeyOfferFor(db, { userId: 'u-sam', person: 'Sam', shared: false }, NOW)).toBe(
			true
		);
		// A second "Not now" starts the 30 days again.
		await passkeyLater(db, 'Pat', days(30));
		expect(await passkeyOfferFor(db, pat, days(45))).toBe(false);
	});
});
