<script lang="ts">
	// Learn: free photo and video lessons from other churches and makers, as plain links in
	// groups (links only, never copied). `/learn#creative` lands here. DESIGN.md "Learn page".
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import SectionHeader from '#lib/components/ui/SectionHeader.svelte';
	import { reveal } from '#lib/motion.js';
	import { page } from '$app/state';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import { editLinkFor } from '#lib/content-registry.js';
	import { linksOf } from '#lib/training-links-page.js';
	import type { CreativeGroup } from '#lib/content/learn.js';

	// `groups` is for the links editor's preview: the draft list, drawn by this same markup.
	let { block, groups }: { block: GuidesBlock; groups?: CreativeGroup[] } = $props();
	const headId = $derived(`${block.id}-h`);
	const linksEdit = $derived(editLinkFor('links', page.data.myRoles));
</script>

<section class="block" id="creative" aria-labelledby={headId} use:reveal>
	<SectionHeader
		display
		id={headId}
		title={block.title}
		lede={block.lede}
		link={block.link ?? undefined}
	/>
	<div class="groups">
		{#each groups ?? linksOf(page.data).creative as group (group.title)}
			<div class="group">
				<h3>{group.title}</h3>
				<ul>
					{#each group.items as g (g.href)}
						<li>
							<a href={g.href} target="_blank" rel="noopener noreferrer">{g.title}</a>
							<span class="note">{g.note}</span>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
	</div>
	{#if linksEdit}
		<p><EditThis href={linksEdit} label="Edit these links" /></p>
	{/if}
</section>

<style>
	.block {
		display: grid;
		gap: var(--pub-stack-2);
		scroll-margin-top: var(--pub-anchor);
	}
	.groups {
		display: grid;
		gap: var(--s-6);
	}
	h3 {
		margin: 0 0 var(--s-2);
		font-size: var(--t-md);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-tight);
		color: var(--ink);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		border-bottom: 1px solid var(--ln);
	}
	li {
		display: grid;
		gap: var(--s-h);
		padding-block: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--acc);
		font-weight: var(--w-semi);
		text-underline-offset: 3px;
	}
	.note {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	@media (min-width: 1024px) {
		.groups {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--s-8) var(--s-12);
		}
	}
</style>
