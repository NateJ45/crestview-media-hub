<script lang="ts">
	// Who is on for the service day, read-only, from an email link.
	import { serviceName, jobName } from '#lib/catalog.js';
	import GoNotice from '#lib/components/go/GoNotice.svelte';
	import GoPage from '#lib/components/go/GoPage.svelte';
	import { Badge, Card, ListRow, StatusMark } from '#lib/components/ui/index.js';
	import { longDate, withAmPm } from '#lib/team.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Who's on · Crestview Media &amp; Worship</title></svelte:head>

{#if data.state === 'expired'}
	<GoPage viewer={data.viewer} prompt={false}>
		<GoNotice
			title="This link has run out"
			body="Email links only work for a few days, and for one thing each. Sign in and it's all there."
		/>
	</GoPage>
{:else if data.state === 'gone'}
	<GoPage viewer={data.viewer} prompt={false}>
		<GoNotice
			title="That Sunday has changed"
			body="Here is what the rota says now."
			current={data.words}
		/>
	</GoPage>
{:else}
	{@const t = data.team}
	<GoPage viewer={data.viewer}>
		<header class="head">
			<h1>Who's on</h1>
			{#if t.date}<p class="meta"><Badge>{longDate(t.date)}</Badge></p>{/if}
		</header>

		{#each t.rows as row (row.id)}
			{#each row.groups as g (g.service)}
				<Card pad="flush" label="{serviceName(g.title, t.date ?? undefined)} team">
					<div class="svc-head">
						<h2 class="h2">
							<Badge tone={g.kind}>{serviceName(g.title, t.date ?? undefined)}</Badge>
						</h2>
						<p class="svc-meta">{g.time ? withAmPm(g.time) : 'Time in the note'}, {g.room}</p>
					</div>
					<ul class="ui-list">
						{#each g.members as m, i (m.role + i)}
							<ListRow
								title={m.needed ? 'Someone needed' : m.you ? `You (${m.name})` : m.name}
								current={m.you}
							>
								{#snippet trailing()}
									{#if m.confirmed}<StatusMark>Confirmed</StatusMark>{/if}
									<Badge tone={m.needed ? 'warn' : m.tone}>{jobName(m.role)}</Badge>
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				</Card>
			{/each}
			{#if row.standby || row.learning}
				<Card title="Also this week" pad="flush">
					<ul class="ui-list">
						{#if row.learning}
							<ListRow title={row.learning} meta="Learning alongside the team" />
						{/if}
						{#if row.standby}<ListRow title={row.standby} meta="Ready to step in" />{/if}
					</ul>
				</Card>
			{/if}
		{:else}
			<Card pad="lg" label="Nothing on the rota">
				<p class="meta">That Sunday is not on the rota any more.</p>
			</Card>
		{/each}
	</GoPage>
{/if}

<style>
	.head {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	h1 {
		font-family: var(--sans);
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		color: var(--ink2);
	}
	.svc-head {
		padding: var(--s-5) var(--s-5) var(--s-4);
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		border-bottom: 1px solid var(--ln);
	}
	.h2 {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.svc-meta {
		color: var(--ink2);
	}
</style>
