// Placeholder people only.
import { describe, expect, it } from 'vitest';
import type { Person } from '#lib/rota-types.js';
import { pastLeavers } from './leavers';

const person = (rota: string, until: string | null, status = 'On rota') =>
	({ rota, until, status }) as Person;

describe('retiring leavers', () => {
	it('retires only people still on the rota whose last Sunday has passed', () => {
		const people = [
			person('Sam', '2026-12-06'),
			person('Pat', '2026-12-13'),
			person('Lee', '2026-12-20'),
			person('Drew', null),
			person('Alex', '2026-11-01', 'Not on rota')
		];
		expect(pastLeavers(people, '2026-12-13').map((p) => p.rota)).toEqual(['Sam']);
		expect(pastLeavers(people, '2026-12-14').map((p) => p.rota)).toEqual(['Sam', 'Pat']);
	});
});
