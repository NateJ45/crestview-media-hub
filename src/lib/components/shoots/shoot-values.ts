// What the shoot form holds while it is open: every field as the words in its box.
import type { SituationKey } from '#lib/shot-list.js';
import type { ShootInput } from '#lib/shoots.js';

export interface ShootValues {
	title: string;
	date: string;
	start: string;
	endTime: string;
	place: string;
	kind: string;
	needs: string;
	brief: string;
	albumUrl: string;
	uploadBy: string;
	situations: SituationKey[];
}

export const emptyShoot = (date = ''): ShootValues => ({
	title: '',
	date,
	start: '',
	endTime: '',
	place: '',
	kind: 'both',
	needs: '2',
	brief: '',
	albumUrl: '',
	uploadBy: '',
	situations: []
});

export const valuesOf = (s: ShootInput): ShootValues => ({
	title: s.title,
	date: s.date,
	start: s.start,
	endTime: s.endTime ?? '',
	place: s.place,
	kind: s.kind,
	needs: String(s.needs),
	brief: s.brief,
	albumUrl: s.albumUrl ?? '',
	uploadBy: s.uploadBy ?? '',
	situations: [...s.situations]
});

/** The same values as the fields a save posts. */
export const fieldsOf = (v: ShootValues): Record<string, string> => ({
	...v,
	situations: v.situations.join(',')
});
