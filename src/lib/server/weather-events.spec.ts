import { describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { storeHubEvents } from './hub-events';
import { produceWeatherEvents } from './weather-events';

// 2026-12-11 15:00 UTC is 10:00 church time, so tomorrow is 2026-12-12.
const NOW = new Date('2026-12-11T15:00:00Z');
const ENV = { WEATHER_LAT: '40.1', WEATHER_LON: '-85.4' };
const FORECAST = {
	daily: {
		weather_code: [1],
		temperature_2m_max: [70.6],
		temperature_2m_min: [57.8],
		precipitation_probability_max: [10]
	}
};

function seed(db: ReturnType<typeof memoryD1>) {
	const ins = (id: string, title: string, place: string, date: string, status = 'open') =>
		db.raw
			.prepare(
				`INSERT INTO events (id, team, title, date, start, place, status, created_by, created_at, updated_at)
				 VALUES (?, 'av', ?, ?, '10:00', ?, ?, 'x', 'x', 'x')`
			)
			.run(id, title, date, place, status);
	ins('e1', 'Picnic', 'Front lawn', '2026-12-12');
	ins('e2', 'Rehearsal', 'Sanctuary', '2026-12-12');
	ins('e3', 'Cleanup', 'Outside', '2026-12-12', 'archived');
	ins('e4', 'Field day', '', '2026-12-20');
}

const fake = (res: () => Response | Promise<Response>) => {
	const asked: string[] = [];
	const f = (async (url: string) => {
		asked.push(url);
		return res();
	}) as unknown as typeof fetch;
	return { f, asked };
};

describe('produceWeatherEvents', () => {
	it('asks nothing when unconfigured or out of range', async () => {
		const db = memoryD1();
		seed(db);
		const { f, asked } = fake(() => new Response(JSON.stringify(FORECAST)));
		for (const env of [{}, { WEATHER_LAT: '99', WEATHER_LON: '0' }])
			expect(await produceWeatherEvents({ db, env, now: NOW, fetch: f })).toEqual([]);
		expect(asked).toEqual([]);
	});

	it('tells only the open outdoor event of tomorrow, once', async () => {
		const db = memoryD1();
		seed(db);
		const { f, asked } = fake(() => new Response(JSON.stringify(FORECAST)));
		const ctx = { db, env: ENV, now: NOW, fetch: f };
		const first = await produceWeatherEvents(ctx);
		expect(first).toHaveLength(1);
		expect(first[0]).toMatchObject({
			key: 'weather:e1:2026-12-12',
			kind: 'weather',
			room: 'event',
			subject: 'e1',
			text: 'Forecast for Saturday: mostly sunny, 58 to 71 F, 10% chance of rain'
		});
		expect(asked[0]).toContain('temperature_unit=fahrenheit');
		expect(asked[0]).toContain('start_date=2026-12-12');
		await storeHubEvents(db, first);
		expect(await produceWeatherEvents(ctx)).toEqual([]);
		expect(asked).toHaveLength(1);
	});

	it('never throws on garbage, 500 or a timeout', async () => {
		const db = memoryD1();
		seed(db);
		const bad = [
			() => new Response('nope'),
			() => new Response('{}', { status: 500 }),
			() => new Response(JSON.stringify({ daily: {} })),
			() => {
				throw new DOMException('timed out', 'TimeoutError');
			}
		];
		for (const b of bad) {
			const { f } = fake(b);
			expect(await produceWeatherEvents({ db, env: ENV, now: NOW, fetch: f })).toEqual([]);
		}
	});
});
