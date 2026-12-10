<script lang="ts">
	// Creative help (DESIGN.md "Creative home and Sunday brief"): the kit bag first, then the field
	// cards, the guides and who to tell.
	import { page } from '$app/state';
	import { Card, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const leads = $derived(
		(page.data as { settings?: { creativeLeads?: string[] } }).settings?.creativeLeads ?? []
	);
</script>

<svelte:head><title>Creative help · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Something's wrong?"
		lede={`Cameras and kit. If it can't wait, tell ${leads.length ? leads.join(' or ') : 'a leader'}.`}
	/>
	<Card title="Kit bag" pad="flush">
		<ul class="ui-list">
			{#each data.kit as k (k.id)}
				<ListRow sem="gear" title={k.name} meta="With you" href={`/my/gear/${k.id}`} />
			{/each}
			<ListRow
				sem="gear"
				title="All photo and video kit"
				meta="Take or bring back"
				href="/my/gear"
			/>
		</ul>
	</Card>
	<Card title="Fixes" pad="flush">
		<ul class="ui-list">
			<ListRow
				sem="shoots"
				title="Photo field card"
				meta="Settings and quick fixes"
				href="/my/shoots/card/photo"
			/>
			<ListRow
				sem="shoots"
				title="Video field card"
				meta="Settings and quick fixes"
				href="/my/shoots/card/video"
			/>
			{#if data.guides}
				<ListRow
					sem="fixes"
					title="Creative guides"
					meta="How to do each job"
					href="/wiki/creative"
				/>
			{/if}
			{#if data.booth}
				<ListRow
					sem="fixes"
					title="Booth help"
					meta="Sound, slides and stream"
					href="/my/help?view=booth"
				/>
			{/if}
		</ul>
	</Card>
</div>
