import { describe, expect, it } from 'vitest';
import {
	forecastText,
	isOutdoor,
	nextDay,
	parseCoords,
	parseForecast,
	weatherWords,
	weekdayOf
} from './weather';

describe('weather helpers', () => {
	it('validates coordinates', () => {
		expect(parseCoords('40.1', '-85.4')).toEqual({ lat: 40.1, lon: -85.4 });
		expect(parseCoords('', '1')).toBeNull();
		expect(parseCoords('abc', '1')).toBeNull();
		expect(parseCoords('91', '0')).toBeNull();
		expect(parseCoords('0', '181')).toBeNull();
	});

	it('spots outdoor events by whole words', () => {
		expect(isOutdoor('Front lawn', 'Picnic')).toBe(true);
		expect(isOutdoor('', 'Outdoor movie night')).toBe(true);
		expect(isOutdoor('The parking lot', 'Cars')).toBe(true);
		expect(isOutdoor('Fellowship hall', 'Parkour class')).toBe(false);
		expect(isOutdoor('Sanctuary', 'Rehearsal')).toBe(false);
	});

	it('words codes plainly', () => {
		expect(weatherWords(1)).toBe('mostly sunny');
		expect(weatherWords(95)).toBe('thunderstorms');
		expect(weatherWords(999)).toBe('mixed weather');
	});

	it('parses a forecast and refuses garbage', () => {
		const ok = parseForecast({
			daily: {
				weather_code: [1],
				temperature_2m_max: [70.6],
				temperature_2m_min: [57.8],
				precipitation_probability_max: [10]
			}
		});
		expect(ok).toEqual({ code: 1, max: 70.6, min: 57.8, rain: 10 });
		expect(parseForecast(null)).toBeNull();
		expect(parseForecast({ daily: { weather_code: ['x'] } })).toBeNull();
	});

	it('words the line', () => {
		expect(weekdayOf('2026-12-12')).toBe('Saturday');
		expect(nextDay('2026-12-31')).toBe('2027-01-01');
		expect(forecastText('2026-12-12', { code: 1, max: 70.6, min: 57.8, rain: 10 })).toBe(
			'Forecast for Saturday: mostly sunny, 58 to 71 F, 10% chance of rain'
		);
		expect(forecastText('2026-12-12', { code: 3, max: 40, min: 30, rain: null })).toBe(
			'Forecast for Saturday: cloudy, 30 to 40 F'
		);
	});
});
