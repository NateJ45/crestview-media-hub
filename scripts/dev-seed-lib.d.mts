export const SEED_NAME: string;
export const SEED_PERSON: string;
export const SEED_MEDIA_IDS: string[];
export const SEED_MEDIA_WIDTH: number;
export const SEED_MEDIA_HEIGHT: number;
export function placeholderPng(
	width: number,
	height: number,
	rgb: [number, number, number]
): Buffer;
export function seedSql(now?: Date): string[];
