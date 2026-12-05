export const SEED_NAME: string;
export const SEED_PERSON: string;
export const SEED_MEDIA_IDS: string[];
export const SEED_VIDEO_IDS: string[];
export const SEED_MEDIA_WIDTH: number;
export const SEED_MEDIA_HEIGHT: number;
export const SEED_BRAND_FILE: string;
export const SEED_GALLERY: string;
export const SEED_SIGNAL_MAP: string;
export const SEED_SHOTS_MAP: string;
export const SEED_PLAN: string;
export const SEED_REVIEW: string;
export const SEED_ROOM: string;
export function placeholderPng(
	width: number,
	height: number,
	rgb: [number, number, number]
): Buffer;
export function placeholderMp4(width?: number, height?: number, seconds?: number): Buffer;
export function seedFiles(): { key: string; type: string; body: Buffer }[];
export function seedSql(now?: Date): string[];
