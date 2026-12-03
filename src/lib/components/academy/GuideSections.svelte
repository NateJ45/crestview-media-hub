<script lang="ts">
	// The Library's last card: the guide tree's top level, Documents (for `library.read`) and the
	// Glossary, in as many columns as fit, so it uses the width instead of a long column.
	import { Card, ListRow } from '#lib/components/ui/index.js';

	let {
		sections,
		documents
	}: { sections: readonly { slug: string; title: string }[]; documents: boolean } = $props();
</script>

<Card
	title="Browse guides by section"
	level={2}
	pad="flush"
	link={{ href: '/wiki', label: 'Guides home' }}
>
	<ul class="ui-list sections" data-vt-cards>
		{#each sections as s (s.slug)}
			<ListRow title={s.title} href="/wiki/{s.slug}" />
		{/each}
		{#if documents}
			<ListRow title="Documents" meta="Manuals and files the team keeps" href="/wiki/library" />
		{/if}
		<ListRow title="Glossary" meta="Words we use, and what they mean" href="/my/learn/terms" />
	</ul>
</Card>

<style>
	.sections {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
	}
</style>
