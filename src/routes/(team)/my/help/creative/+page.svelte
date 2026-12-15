<script lang="ts">
	import { jobName } from '#lib/catalog.js';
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
		lede={`If it can't wait, tell ${leads.length ? leads.join(' or ') : 'a leader'}.`}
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
				plainTile
				title="{jobName('photo')} field card"
				meta="Settings and quick fixes"
				href="/my/shoots/card/photo"
			/>
			<ListRow
				sem="shoots"
				plainTile
				title="{jobName('video')} field card"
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
	{#if data.series || data.loop}
		<!-- What the team makes for Sundays (flow audit package 7): the series and its art due dates,
		     and the loop slides as they play before the service. -->
		<Card title="For Sundays" pad="flush">
			<ul class="ui-list">
				{#if data.series}
					<ListRow
						sem="series"
						title="Sermon series"
						meta="What we are preaching, and when the art is due"
						href="/my/series"
					/>
				{/if}
				{#if data.loop}
					<ListRow
						sem="loop"
						title="Loop slides"
						meta="The announcement loop, full screen"
						href="/loop"
					/>
				{/if}
			</ul>
		</Card>
	{/if}
</div>
