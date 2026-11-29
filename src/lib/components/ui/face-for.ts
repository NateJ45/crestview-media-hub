// The one place an avatar looks up what to draw for a name. Signed-in layouts that may show
// member pictures put `faces` in their layout data (loadFaces, capability team.directory);
// everywhere else, public pages included, there is none and the initial is drawn.
import { page } from '$app/state';
import { faceKey, type Face, type Faces } from '#lib/profiles.js';

export function faceFor(name: string): Face | null {
	try {
		const faces = (page.data as { faces?: Faces } | undefined)?.faces;
		const key = faceKey(name);
		return faces && Object.hasOwn(faces, key) ? faces[key] : null;
	} catch {
		// Rendered outside a request (tests): no pictures.
		return null;
	}
}
