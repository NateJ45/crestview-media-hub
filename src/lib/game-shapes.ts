// The five plates emblems are drawn on (48 by 48): plain shapes, no art, shared by the level
// marks and the badge emblems. Original geometry; nothing copied from any game or brand.
export type Plate = 'disc' | 'square' | 'hex' | 'octagon' | 'crest';

export const PLATES: Record<Plate, string> = {
	disc: 'M24 3a21 21 0 1 0 0 42a21 21 0 1 0 0-42z',
	square: 'M14 5h20a9 9 0 0 1 9 9v20a9 9 0 0 1-9 9H14a9 9 0 0 1-9-9V14a9 9 0 0 1 9-9z',
	hex: 'M24 3l18 10.5v21L24 45 6 34.5v-21z',
	octagon: 'M15 4h18l11 11v18L33 44H15L4 33V15z',
	crest: 'M24 3l18 6v15c0 11-8 18-18 22C14 42 6 35 6 24V9z'
};

/** The plate a badge tier is drawn on. */
export const TIER_PLATE: Record<string, Plate> = {
	bronze: 'disc',
	silver: 'square',
	gold: 'hex',
	crown: 'crest'
};
