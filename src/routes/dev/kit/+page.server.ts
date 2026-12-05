// Dev-only component gallery for the polish campaign (docs/DESIGN.md "Polish bar"). A 404 anywhere
// that is not `vite dev`: it never ships to signed-out people, is in no nav and no sitemap.
import { dev } from '$app/env';
import { error } from '@sveltejs/kit';

export function load() {
	if (!dev) error(404, 'Not found');
	return {};
}
