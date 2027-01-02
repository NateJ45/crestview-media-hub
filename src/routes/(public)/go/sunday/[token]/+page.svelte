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

{#if data.state !== 'ok'}
	<GoNotice
		kind={data.state}
		current={data.state === 'gone' ? data.words : null}
		viewer={data.viewer}
	/>
{:else}
	{@const t = data.team}
	<GoPage viewer={data.viewer} title="Who's on" lede={t.date ? longDate(t.date) : null}>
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
			<Card pad="lg" label="Nothing on the schedule">
				<p class="meta">That Sunday is not on the schedule any more.</p>
			</Card>
		{/each}
	</GoPage>
{/if}

<style>
	.meta {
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
