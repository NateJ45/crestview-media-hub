// What XP unlocks: cosmetic and in-app only. A ring around the person's own avatar (its look
// follows the level), a console accent for the ring and gauge picked from the existing palette,
// and the level title under their name. No money, prizes or anything a coordinator must hand
// out. The choice is stored per person (`xp_seen`); an unlocked-by-level rule keeps it honest.
import { levelDef, type GameHue } from './xp.js';

export type AccentId = '' | 'sound' | 'pp' | 'cam' | 'stream' | 'photo' | 'video';
export type FrameId = 'segments' | 'solid' | 'double' | 'none';

export interface Accent {
	id: AccentId;
	label: string;
	/** The colour token it paints with (never a hard-coded hue). */
	token: string;
	unlock: number;
}

export const ACCENTS: readonly Accent[] = [
	{ id: '', label: 'Level colour', token: '', unlock: 1 },
	{ id: 'sound', label: 'Teal', token: '--sound', unlock: 2 },
	{ id: 'pp', label: 'Blue', token: '--pp', unlock: 3 },
	{ id: 'cam', label: 'Violet', token: '--cam', unlock: 4 },
	{ id: 'stream', label: 'Plum', token: '--stream', unlock: 5 },
	{ id: 'photo', label: 'Ochre', token: '--photo', unlock: 6 },
	{ id: 'video', label: 'Coral', token: '--video', unlock: 7 }
];

export interface Frame {
	id: FrameId;
	label: string;
	unlock: number;
	note: string;
}

export const FRAMES: readonly Frame[] = [
	{ id: 'segments', label: 'Level segments', unlock: 1, note: 'One segment lights per level.' },
	{ id: 'solid', label: 'Plain ring', unlock: 1, note: 'A single clean ring.' },
	{ id: 'double', label: 'Double ring', unlock: 5, note: 'A second ring around the first.' },
	{ id: 'none', label: 'No ring', unlock: 1, note: 'Just your initial.' }
];

export const isAccent = (v: unknown): v is AccentId =>
	typeof v === 'string' && ACCENTS.some((a) => a.id === v);
export const isFrame = (v: unknown): v is FrameId =>
	typeof v === 'string' && FRAMES.some((f) => f.id === v);

export const accentUnlocked = (id: AccentId, level: number) =>
	level >= (ACCENTS.find((a) => a.id === id)?.unlock ?? 99);
export const frameUnlocked = (id: FrameId, level: number) =>
	level >= (FRAMES.find((f) => f.id === id)?.unlock ?? 99);

export interface RewardChoice {
	accent: AccentId;
	frame: FrameId;
}

export const DEFAULT_REWARD: RewardChoice = { accent: '', frame: 'segments' };

/** A stored choice, with anything locked or unknown folded back to the default. */
export function effectiveReward(
	choice: Partial<{ accent: unknown; frame: unknown }> | null,
	level: number
): RewardChoice {
	const accent = isAccent(choice?.accent) ? choice.accent : DEFAULT_REWARD.accent;
	const frame = isFrame(choice?.frame) ? choice.frame : DEFAULT_REWARD.frame;
	return {
		accent: accentUnlocked(accent, level) ? accent : DEFAULT_REWARD.accent,
		frame: frameUnlocked(frame, level) ? frame : DEFAULT_REWARD.frame
	};
}

/** The CSS colour for a person's ring and gauge: their accent, else their level's own hue. */
export function accentColor(accent: AccentId, level: number): string {
	const a = ACCENTS.find((x) => x.id === accent);
	return a?.token ? `var(${a.token})` : hueVar(levelDef(level).hue);
}

export const hueVar = (h: GameHue) => `var(--game-${h})`;
