// Weather words for event rooms (README "Hub integrations"). Pure and import-free; tested in
// weather.spec.ts. Forecast parsing, plain wording and the "is this outdoors" test.

export interface DayForecast {
	code: number;
	max: number;
	min: number;
	/** Chance of rain, 0 to 100, or null when the answer has none. */
	rain: number | null;
}

/** Coordinates as numbers in range, or null (unset or bad = no request). */
export function parseCoords(lat: string, lon: string): { lat: number; lon: number } | null {
	if (!lat.trim() || !lon.trim()) return null;
	const a = Number(lat);
	const o = Number(lon);
	if (!Number.isFinite(a) || !Number.isFinite(o)) return null;
	if (a < -90 || a > 90 || o < -180 || o > 180) return null;
	return { lat: a, lon: o };
}

const OUTDOOR = /\b(outdoors?|outside|lawn|field|parking lot|park|pavilion)\b/i;

/** An event is outdoors when its place or title says so. */
export const isOutdoor = (place: string, title: string): boolean =>
	OUTDOOR.test(place ?? '') || OUTDOOR.test(title ?? '');

/** Plain words for a WMO weather code. */
export function weatherWords(code: number): string {
	if (code === 0) return 'sunny';
	if (code === 1) return 'mostly sunny';
	if (code === 2) return 'partly cloudy';
	if (code === 3) return 'cloudy';
	if (code === 45 || code === 48) return 'foggy';
	if (code >= 51 && code <= 57) return 'light drizzle';
	if (code === 61 || code === 80) return 'light rain';
	if (code === 63 || code === 81) return 'rain';
	if (code === 65 || code === 82) return 'heavy rain';
	if (code === 66 || code === 67) return 'freezing rain';
	if (code >= 71 && code <= 77) return 'snow';
	if (code === 85 || code === 86) return 'snow showers';
	if (code >= 95 && code <= 99) return 'thunderstorms';
	return 'mixed weather';
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** The first day of an Open-Meteo `daily` answer, or null when it is not well formed. */
export function parseForecast(json: unknown): DayForecast | null {
	const d = (json as { daily?: Record<string, unknown[]> } | null)?.daily;
	if (!d || typeof d !== 'object') return null;
	const code = num(d.weather_code?.[0]);
	const max = num(d.temperature_2m_max?.[0]);
	const min = num(d.temperature_2m_min?.[0]);
	if (code === null || max === null || min === null) return null;
	return { code, max, min, rain: num(d.precipitation_probability_max?.[0]) };
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The weekday name of a YYYY-MM-DD date. */
export const weekdayOf = (date: string): string => {
	const t = Date.parse(`${date}T12:00:00Z`);
	return Number.isFinite(t) ? DAYS[new Date(t).getUTCDay()] : '';
};

/** The day after a YYYY-MM-DD date. */
export const nextDay = (date: string): string =>
	new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** "Forecast for Saturday: mostly sunny, 58 to 71 F, 10% chance of rain" */
export function forecastText(date: string, f: DayForecast): string {
	const parts = [weatherWords(f.code), `${Math.round(f.min)} to ${Math.round(f.max)} F`];
	if (f.rain !== null) parts.push(`${Math.round(f.rain)}% chance of rain`);
	return `Forecast for ${weekdayOf(date)}: ${parts.join(', ')}`;
}
