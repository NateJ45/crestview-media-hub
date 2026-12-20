<script lang="ts">
	// The public pages as a shelf of cards (`PageCards`, DESIGN.md "Public pages list"): each page's
	// outline, where it stands (published, draft changes, planned) and who changed it last, each
	// opening its editor. "Copy today's words in" is not here: each page's editor offers it for that
	// page while it is missing or still holds older words.
	import type { BlockType } from '#lib/blocks/types.js';
	import { fmtAgo } from '#lib/admin-format.js';
	import type { ShownRow, WordRow } from '#lib/website-words.js';
	import PageCards, { type PageCard } from '../pages/PageCards.svelte';

	let {
		rows,
		outlines
	}: {
		rows: readonly ShownRow[];
		/** Each page's outline by its slug. */
		outlines: Record<string, BlockType[]>;
	} = $props();

	const TONE = {
		'state-live': 'ok',
		'state-unpublished': 'warn',
		'state-draft': 'info'
	} as const;
	const cards: PageCard[] = $derived(
		(rows as readonly WordRow[]).map((p) => {
			const slug = p.id.replace(/^page-/, '');
			return {
				slug,
				label: p.name,
				path: p.path ?? '',
				outline: outlines[slug] ?? [],
				state: {
					label: p.chip.label,
					tone: TONE[p.chip.state as keyof typeof TONE] ?? 'neutral'
				},
				line: p.by && p.at ? `Last changed by ${p.by}, ${fmtAgo(p.at)}.` : '',
				planned: p.planned
			};
		})
	);
</script>

<PageCards pages={cards} tour="data-table" />
