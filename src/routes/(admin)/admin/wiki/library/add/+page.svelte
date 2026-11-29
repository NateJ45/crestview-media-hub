<script lang="ts">
	import { slide } from 'svelte/transition';
	import Icon from '#lib/components/Icon.svelte';
	import LibraryForm from '#lib/components/library/LibraryForm.svelte';
	import { prefersReducedMotion } from '#lib/motion.js';
	import AdminHeader from '../../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let added = $state<{ id: string; title: string; searchable: boolean }[]>([]);
</script>

<AdminHeader
	title="Add to the library"
	lede="Photograph a page or choose a file, say what it is, and save. Then the next one."
	back={{ href: '/admin/wiki/library', label: 'All documents' }}
/>

{#if added.length}
	<ul class="done" role="status">
		{#each added as a (a.id)}
			<li transition:slide={{ duration: prefersReducedMotion() ? 0 : 200 }}>
				<Icon name="check" size={20} />
				<span>
					Saved <a href="/wiki/library/{a.id}">{a.title}</a>.
					{#if !a.searchable}
						Not searchable inside yet:
						<a href="/admin/wiki/library/{a.id}">type what it says</a>.
					{/if}
				</span>
			</li>
		{/each}
	</ul>
{/if}

<LibraryForm
	quick
	gear={data.gear}
	guides={data.guides}
	others={data.others}
	onsaved={(saved) => {
		added = [saved, ...added].slice(0, 5);
		window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
	}}
/>

<style>
	.done {
		margin: 0 0 var(--gutter);
		padding: var(--s-3) var(--s-4);
		list-style: none;
		border-radius: var(--r-md);
		background: var(--accbg);
	}
	.done li {
		display: flex;
		gap: var(--s-3);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.done :global(svg) {
		flex: none;
		color: var(--acc);
	}
</style>
