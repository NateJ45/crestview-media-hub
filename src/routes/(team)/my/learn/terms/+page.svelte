<script lang="ts">
	// The glossary A to Z (docs/REFERENCE.md "Glossary", DESIGN.md "Glossary terms"). A reading page: the
	// list keeps a measure. Terms come from the root layout (published over the code default).
	import { page } from '$app/state';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import GlossaryList from '#lib/components/academy/GlossaryList.svelte';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { editLinkFor } from '#lib/content-registry.js';
	import type { GlossaryTerm } from '#lib/glossary.js';

	const terms = $derived((page.data as { terms?: GlossaryTerm[] }).terms ?? []);
	const edit = $derived(editLinkFor('glossary', page.data.myRoles));
</script>

<Seo title="Glossary" noindex />

<div class="page-wrap page-col">
	<!-- The header lines up with the glossary's 70ch column (GlossaryList). -->
	<div class="head-col" style:--head-m="70ch">
		<AcademyHeader
			current="/my/learn/library"
			title="Glossary"
			lede="Words you will meet in the guides and on Sunday, in plain English. In a guide, a word with a dotted underline opens its meaning."
		>
			{#snippet actions()}
				{#if edit}<EditThis href={edit} label="Edit the glossary" />{/if}
			{/snippet}
		</AcademyHeader>
	</div>
	<GlossaryList {terms} />
</div>
