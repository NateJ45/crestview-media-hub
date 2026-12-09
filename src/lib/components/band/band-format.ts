import type { ServiceKind } from '#lib/band.js';
import { SERVICE_KIND_LABELS } from '#lib/band.js';

/** "Contemporary", "Traditional", or a special service's own name. */
export const serviceWords = (kind: ServiceKind, name: string): string =>
	kind === 'special' && name ? name : SERVICE_KIND_LABELS[kind];

export type PositionName = { id: string; name: string };
export const positionName = (positions: readonly PositionName[], id: string): string =>
	positions.find((p) => p.id === id)?.name ?? 'Band';
