<script lang="ts">
	// Documents as list rows (a gear page, a guide). Current before old, then manuals, wiring and
	// procedures, then the rest (notes and paperwork last); a row that is not current says so.
	import { ListRow } from '#lib/components/ui/index.js';
	import {
		datedWords,
		libraryHref,
		LIBRARY_KIND_WORDS,
		LIBRARY_STATUS_WORDS,
		type LibraryCard
	} from '#lib/library.js';

	let { docs }: { docs: LibraryCard[] } = $props();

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
	const meta = (d: LibraryCard) =>
		[
			d.status === 'current' ? '' : `${LIBRARY_STATUS_WORDS[d.status]}, not today's instructions`,
			LIBRARY_KIND_WORDS[d.kind],
			d.dated ? datedWords(d.dated) : ''
		]
			.filter(Boolean)
			.join(' · ');
</script>

<ul class="ui-list">
	{#each ordered as d (d.id)}
		<ListRow title={d.title} meta={meta(d)} href={libraryHref(d.id)} sem="lib-{d.kind}" />
	{/each}
</ul>
