// The bench ("Who does each job") shows each job's photo beside its row (round 2, after the
// catalogue's studio-seven-agency-archive). The picture is the one the page's own jobs block
// chose for that job (so an editor's pick and the media library's release apply), else the
// job's built-in default. No picture at all: the row keeps its icon tile and the stage draws
// the job's panel. Pictures only, never a person's name.
import { jobDetails } from '#lib/content/jobs.js';
import { mediaRef } from './photos';
import type { Block } from './types';

export function benchPhotoRefs(blocks: readonly Block[] | undefined): Record<string, string> {
	const out: Record<string, string> = {};
	for (const j of jobDetails) {
		const ref = mediaRef(j.photo);
		if (ref) out[j.key] = ref;
	}
	for (const b of blocks ?? []) {
		if ((b.type !== 'jobCards' && b.type !== 'controlRoom') || b.hidden) continue;
		for (const j of b.jobs) if (j.photo) out[j.key] = j.photo;
	}
	return out;
}
