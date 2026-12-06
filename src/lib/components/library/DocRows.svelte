<script lang="ts">
	// Documents as list rows (a gear page, a guide). Current before old, then manuals, wiring and
	// procedures, then the rest (notes and paperwork last); a row that is not current says so.
	// A document only leaders may open says "Leaders only" with a lock (only people who manage
	// the library ever receive such a row: the server leaves it out for everyone else).
	import Icon from '../Icon.svelte';
	import { ListRow } from '#lib/components/ui/index.js';
	import type { CtxSpec } from '../ui/context-menu.svelte.js';
	import {
		datedWords,
		libraryHref,
		LIBRARY_KIND_WORDS,
		LIBRARY_STATUS_WORDS,
		type LibraryCard
	} from '#lib/library.js';

	// `menu`: a row's own right-click items (the Library's "Show only"), DESIGN.md "Context menus".
	let { docs, menu }: { docs: LibraryCard[]; menu?: (d: LibraryCard) => CtxSpec | null } = $props();

	const RANK: Partial<Record<LibraryCard['kind'], number>> = {
		manual: 0,
		wiring: 1,
		procedure: 2,
		checklist: 3
	};
	const rank = (d: LibraryCard) => RANK[d.kind] ?? 9;
	const ordered = $derived(
		[...docs].sort(
			(a, b) => Number(a.status !== 'current') - Number(b.status !== 'current') || rank(a) - rank(b)
		)
	);
	const facts = (d: LibraryCard) => [
		d.status === 'current' ? '' : `${LIBRARY_STATUS_WORDS[d.status]}, not today's instructions`,
		LIBRARY_KIND_WORDS[d.kind],
		d.dated ? datedWords(d.dated) : ''
	];
</script>

<ul class="ui-list">
	{#each ordered as d (d.id)}
		<ListRow
			title={d.title}
			facts={facts(d)}
			href={libraryHref(d.id)}
			sem="lib-{d.kind}"
			menu={menu ? () => menu(d) : undefined}
		>
			{#snippet status()}
				{#if d.visibility === 'coordinators'}
					<span class="lock"><Icon name="lock" size={14} />Leaders only</span>
				{/if}
			{/snippet}
		</ListRow>
	{/each}
</ul>

<style>
	.lock {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
</style>
