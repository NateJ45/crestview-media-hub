// The sound desk trainer's 3D model in R2 `MEDIA` (DESIGN.md "Desk trainer, 3D view"): a
// gzipped glTF and its sidecar under desk/<version>/3d/, put there by `scripts/desk3d-import.mjs`
// beside the pictures of the same version. The page only asks whether both are there; the
// browser fetches them through the 3D route when someone presses "Rotate in 3D".
import { desk3dKey } from '#lib/desk3d.js';

/** True when this version has both the model and its sidecar. Never throws. */
export async function desk3dAvailable(
	bucket: R2Bucket | undefined,
	version: string | null | undefined
): Promise<boolean> {
	if (!bucket || !version) return false;
	try {
		const [glb, side] = await Promise.all([
			bucket.head(desk3dKey(version, 'model.glb.gz')),
			bucket.head(desk3dKey(version, 'model.json'))
		]);
		return !!glb && !!side;
	} catch {
		return false;
	}
}

/** Content types the 3D route answers with, by file. */
export const DESK3D_TYPES = {
	'model.glb.gz': 'application/gzip',
	'model.json': 'application/json'
} as const;
