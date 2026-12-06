// The guides: every live guide as a tree (no bodies), for the sidebar and the home page.
// The (team) layout above has already checked the person is on the team.
import { env } from 'cloudflare:workers';
import { guideTree } from '#lib/server/wiki.js';
import type { LayoutServerLoad } from './$types';

// Course lessons stay out of the tree (`guideTree`). The guide page reads the same tree itself
// and never asks for this load's data (`await parent()` would re-run the whole frame on every
// guide-to-guide click: docs/PERFORMANCE.md "Academy and guides, 2026-12-05").
export const load: LayoutServerLoad = async () => ({ tree: await guideTree(env.DB) });
