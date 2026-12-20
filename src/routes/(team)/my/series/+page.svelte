<script lang="ts">
	// The sermon series calendar (docs/REFERENCE.md "Sunday prep"): read only for the team (SeriesCards).
	// A leader with the right to manage series also has the editor one step away at `?view=manage`
	// (PrepSeries): add, edit, pick the artwork, search, archive and bring back.
	import { page } from '$app/state';
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import SeriesCards from '#lib/components/content/SeriesCards.svelte';
	import PrepSeries from '#lib/components/content/PrepSeries.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const managing = $derived(!!data.manage && page.url.searchParams.get('view') === 'manage');
	let adding = $state(false);
</script>

<svelte:head>
	{#if managing}<title>Manage series · Crestview Media &amp; Worship</title>{/if}
</svelte:head>

{#if managing && data.manage}
	<div class="page-wrap page-col">
		<PageHeader title="Manage series" back={{ href: '/my/series', label: 'Series' }}>
			{#snippet actions()}
				<Button type="button" icon="plus" onclick={() => (adding = true)}>Add a series</Button>
			{/snippet}
		</PageHeader>
		<PrepSeries
			data={{ today: data.today, series: data.manage.series, choices: data.manage.choices }}
			{form}
			bind:adding
		/>
	</div>
{:else}
	<SeriesCards {data} manage={!!data.manage} />
{/if}
