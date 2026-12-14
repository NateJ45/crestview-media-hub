// The catalogue of places and services (docs/FLEXIBLE-SERVICES-PLAN.md step 1): what the church's
// rooms are called, and each service's name, usual place and livestream. Leaders change it in
// Rota setup; code means a service by its permanent key (`trad`, `cont`), which the code writes
// as `Traditional` and `Contemporary`, never by the name. Pure, no bindings.
//
// One copy is current at a time: the server sets it for each request (hooks.server.ts) and the
// root layout sets it in the browser. It is the same for everyone (church settings, no person's
// own rows), so a module variable is safe.
import type { ServiceName } from './team.js';

export type ServiceKey = 'trad' | 'cont';

export const SERVICE_KEYS: Record<ServiceName, ServiceKey> = {
	Traditional: 'trad',
	Contemporary: 'cont'
};

export interface Place {
	id: string;
	name: string;
	retired: boolean;
	version: number;
}

export interface ServiceType {
	key: ServiceKey;
	name: string;
	/** The usual place; '' when none is set. */
	placeId: string;
	streamed: boolean;
	version: number;
}

export interface Catalog {
	/** In the leaders' order, retired ones included (old rows still name them). */
	places: Place[];
	types: ServiceType[];
}

/** The code default: what migration 0219 seeds, and what a failed read falls back to. */
export const DEFAULT_CATALOG: Catalog = {
	places: [
		{ id: 'main', name: 'Main Sanctuary', retired: false, version: 1 },
		{ id: 'middle', name: 'Middle Sanctuary', retired: false, version: 1 }
	],
	types: [
		{ key: 'trad', name: 'Traditional', placeId: 'main', streamed: true, version: 1 },
		{ key: 'cont', name: 'Contemporary', placeId: 'middle', streamed: false, version: 1 }
	]
};

let current: Catalog = DEFAULT_CATALOG;

export function setCatalog(next: Catalog | null | undefined): void {
	current = next?.types?.length ? next : DEFAULT_CATALOG;
}

export const catalog = (): Catalog => current;

export function serviceType(service: ServiceName): ServiceType {
	const key = SERVICE_KEYS[service];
	return (
		current.types.find((t) => t.key === key) ?? DEFAULT_CATALOG.types.find((t) => t.key === key)!
	);
}

/** The words people see for a service: its name in Rota setup. Anything else comes back as is. */
export function serviceName(service: string): string {
	return Object.hasOwn(SERVICE_KEYS, service) ? serviceType(service as ServiceName).name : service;
}

/** The service a piece of typed or imported words means, by its current name or its old one. */
export function serviceNamed(words: string): ServiceName | null {
	const w = words.toLowerCase();
	const all = Object.keys(SERVICE_KEYS) as ServiceName[];
	return (
		all.find((s) => w.includes(serviceName(s).toLowerCase())) ??
		all.find((s) => w.includes(s.toLowerCase())) ??
		null
	);
}

export function placeName(id: string | null | undefined): string {
	return (id && current.places.find((p) => p.id === id)?.name) || '';
}

/** The usual room of a service ('' when none is set). */
export const roomOf = (service: ServiceName): string => placeName(serviceType(service).placeId);

/** The row a room is asked about: a special service may meet somewhere of its own. */
export interface PlacedRow {
	special?: boolean;
	placeId?: string | null;
	placeOther?: string | null;
}

/** Where a service meets on one row: the special's own place first, else the usual room. */
export function roomFor(service: ServiceName, row?: PlacedRow | null): string {
	const own = row?.special ? row.placeOther || placeName(row.placeId) : '';
	return own || roomOf(service);
}

/** The room of a job: one service's, or both services' rooms for a whole-Sunday job. */
export function jobRoom(service: ServiceName | 'Both services', row?: PlacedRow | null): string {
	if (service !== 'Both services') return roomFor(service, row);
	const all = (Object.keys(SERVICE_KEYS) as ServiceName[]).map((s) => roomFor(s, row));
	return [...new Set(all.filter(Boolean))].join(' and ');
}

/** The rooms a person may pick today: every place not retired, in the leaders' order. */
export const activePlaces = (): Place[] => current.places.filter((p) => !p.retired);

export const placeNames = (): string[] => activePlaces().map((p) => p.name);
