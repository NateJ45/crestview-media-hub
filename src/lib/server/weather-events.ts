// Weather producer (README "Hub integrations"): the day before an outdoor event, one calm
// forecast line for that event's room. Open-Meteo needs no key; it is asked only when
// WEATHER_LAT and WEATHER_LON are set, only for an outdoor event tomorrow that has no line yet.
// Never throws, uses ctx.fetch with a timeout and a size cap, keeps words and numbers only.
import { eventKey, envText, type HubEvent } from '#lib/hub-events.js';
import { CHURCH_TZ } from '#lib/service-status.js';
import { forecastText, isOutdoor, nextDay, parseCoords, parseForecast } from '#lib/weather.js';
import type { Producer } from './hub-events.js';
import { readCapped } from './read-capped.js';

export const WEATHER_API = 'https://api.open-meteo.com/v1/forecast';
const MAX_BODY = 32_000;
const MAX_EVENTS = 5;

const churchToday = (now: Date): string =>
	new Intl.DateTimeFormat('en-CA', { timeZone: CHURCH_TZ }).format(now);

export const produceWeatherEvents: Producer = async (ctx) => {
	try {
		const at = parseCoords(envText(ctx.env, 'WEATHER_LAT'), envText(ctx.env, 'WEATHER_LON'));
		if (!at) return [];
		const date = nextDay(churchToday(ctx.now));
		const { results } = await ctx.db
			.prepare(
				`SELECT id, title, place FROM events
				 WHERE date = ?1 AND status != 'archived' AND draft = 0 ORDER BY start, id`
			)
			.bind(date)
			.all<{ id: string; title: string; place: string }>();
		const outdoor: { id: string }[] = [];
		for (const e of results) {
			if (!isOutdoor(e.place, e.title)) continue;
			const seen = await ctx.db
				.prepare('SELECT 1 AS x FROM hub_events WHERE key = ?1')
				.bind(eventKey('weather', e.id, date))
				.first();
			if (!seen) outdoor.push({ id: e.id });
			if (outdoor.length >= MAX_EVENTS) break;
		}
		if (!outdoor.length) return [];

		const url =
			`${WEATHER_API}?daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
			`&temperature_unit=fahrenheit&timezone=auto&latitude=${at.lat}&longitude=${at.lon}` +
			`&start_date=${date}&end_date=${date}`;
		const res = await ctx.fetch(url, { signal: AbortSignal.timeout(8000) });
		if (!res.ok) return [];
		const bytes = await readCapped(res.body, MAX_BODY);
		if (!bytes) return [];
		const forecast = parseForecast(JSON.parse(new TextDecoder().decode(bytes)));
		if (!forecast) return [];
		const text = forecastText(date, forecast);
		const out: HubEvent[] = outdoor.map((e) => ({
			key: eventKey('weather', e.id, date),
			kind: 'weather',
			room: 'event',
			subject: e.id,
			text,
			at: ctx.now.toISOString()
		}));
		return out;
	} catch {
		return [];
	}
};
