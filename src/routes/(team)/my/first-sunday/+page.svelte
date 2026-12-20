<script lang="ts">
	// The First Sunday pack: a reading page with a measure. The parts of the pack are the page;
	// your own day, who to ask and the things you can do are in the page aside (above the pack
	// on a phone). docs/DESIGN.md "First Sunday pack".
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import {
		Avatar,
		Button,
		Card,
		PageAside,
		PageHeader,
		Sketch,
		Tabs
	} from '#lib/components/ui/index.js';
	import PackParts from '#lib/components/team/PackParts.svelte';
	import { TEAM_WORDS } from '#lib/first-sunday.js';
	import { longDate } from '#lib/team.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>First Sunday · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<div class="head-col by-aside" style:--head-m="52rem">
		<PageHeader title={data.pack.title} back={{ href: '/my', label: 'My Schedule' }}>
			{#snippet tabs()}
				<Tabs
					label="Which team"
					current={`/my/first-sunday?team=${data.pack.team}`}
					items={data.teams.map((t) => ({
						href: `/my/first-sunday?team=${t}`,
						label: TEAM_WORDS[t]
					}))}
				/>
			{/snippet}
			{#snippet actions()}
				{#if can(page.data.myRoles, 'firstSunday.edit')}
					<EditThis href="/admin/first-sunday?team={data.pack.team}" />
				{/if}
			{/snippet}
		</PageHeader>
	</div>

	<PageAside label="Your first Sunday" first measure="52rem">
		<PackParts parts={data.pack.parts} body={data.pack.body} />
		{#snippet aside()}
			<Card title="Your day" tone="sky">
				<Sketch name="door" size={112} />
				{#if data.plan}
					<p><strong>{longDate(data.plan.date)}</strong>, watching {data.plan.jobLabel}.</p>
					{#if data.plan.buddy}
						<div class="cluster">
							<Avatar name={data.plan.buddy} size={40} />
							<p>You'll be with <strong>{data.plan.buddy}</strong>.</p>
						</div>
					{/if}
				{:else}
					<p>No day picked yet. A leader will agree one with you.</p>
				{/if}
				{#if data.coordinators.length}
					<p>
						Questions? Ask {new Intl.ListFormat('en-US', { type: 'disjunction' }).format(
							data.coordinators
						)}.
					</p>
				{/if}
				<div class="stack">
					{#if data.calendar && data.plan}
						<Button variant="secondary" icon="calendar" href="/my/calendar">
							Add it to your calendar
						</Button>
					{/if}
					<Button
						variant="secondary"
						icon="route"
						href={data.plan ? `/my/learn/paths?job=${data.plan.job}` : '/my/learn/paths'}
					>
						Your learning path
					</Button>
				</div>
			</Card>
		{/snippet}
	</PageAside>
</div>
