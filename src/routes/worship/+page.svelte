<script lang="ts">
	// Worship overview: who is on the booth this Sunday for each service (first names), the
	// order of service and this week's worship documents, worship news, and the Band and booth
	// guides and course. One lead element per screen: the services. Read only.
	import WorshipDocs from '#lib/components/WorshipDocs.svelte';
	import {
		Avatar,
		Badge,
		Button,
		Card,
		EmptyState,
		JobCell,
		ListRow,
		PageHeader
	} from '#lib/components/ui/index.js';
	import { longDate, withAmPm } from '#lib/team.js';
	import { shortDay } from '#lib/search/dates.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const s = $derived(data.week);
	const time = (v: string | null) => (v ? withAmPm(v) : 'Time in the note');
	const day = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			timeZone: 'America/New_York'
		});
</script>

<svelte:head><title>Worship · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title={s.date ? "This Sunday's services" : 'No services coming up'}
		lede={s.date
			? 'Who is on the media booth for each service, and how the morning runs.'
			: 'The rota has nothing in the next few weeks.'}
		status={s.date ? longDate(s.date) : undefined}
	>
		{#snippet actions()}
			{#if s.date}
				<Button href="/worship/order" icon="list">
					{data.hasOrder ? "This Sunday's order" : 'The usual order'}
				</Button>
			{/if}
			{#if data.canWriteNews}
				<Button href="/admin/news" variant="secondary" icon="edit">Write worship news</Button>
			{/if}
		{/snippet}
	</PageHeader>

	<div class="col-rail">
		<div class="stack">
			{#if !s.date}
				<Card pad="lg" label="No services">
					<EmptyState title="Nothing on the rota yet" icon="calendar">
						When the media coordinators add the next Sundays, the services show here.
					</EmptyState>
				</Card>
			{:else}
				{#each s.services as g (g.title)}
					<Card title={g.title} figure="{time(g.time)}, {g.room}" pad="flush">
						<ul class="ui-list">
							{#each g.members as m (m.role)}
								<ListRow title={m.needed ? 'Someone needed' : m.first}>
									{#snippet leading()}
										<Avatar name={m.needed ? '?' : m.first} size={40} />
									{/snippet}
									{#snippet trailing()}
										{#if m.needed}<Badge tone="warn">Needed</Badge>{/if}
										<JobCell job={m.tone} name={m.role} />
									{/snippet}
								</ListRow>
							{/each}
						</ul>
					</Card>
				{/each}
			{/if}
			{#if data.worship}
				<WorshipDocs week={data.worship} orderHref="/worship/order" />
			{/if}
		</div>

		<div class="rail">
			<Card
				title="Worship news"
				figure={data.news.unread ? `${data.news.unread} new` : undefined}
				pad="flush"
			>
				{#if data.news.items.length}
					<ul class="ui-list">
						{#each data.news.items as n (n.slug)}
							<ListRow title={n.title} meta={day(n.publishedAt)} href="/worship/news#{n.slug}">
								{#snippet trailing()}
									{#if n.unread}<Badge tone="info">New</Badge>{/if}
									{#if n.pinned}<Badge tone="warn">Pinned</Badge>{/if}
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				{:else}
					<p class="calm">Nothing posted for the worship team yet.</p>
				{/if}
				<p class="more"><a href="/worship/news">All news</a></p>
			</Card>

			{#if data.myEvents.length}
				<Card title="Your events" figure={data.myEvents.length} pad="flush">
					<ul class="ui-list">
						{#each data.myEvents as e (e.id)}
							<ListRow
								title={e.title}
								meta="{shortDay(e.date)}, {e.time}{e.place ? `, ${e.place}` : ''}. {e.roles.join(
									', '
								)}"
								href={data.eventsLink ? `/my/events?open=${e.id}` : undefined}
							/>
						{/each}
					</ul>
					{#if !data.eventsLink}
						<p class="more calm-note">To change a place, ask the worship leader.</p>
					{/if}
				</Card>
			{/if}

			<Card title="Band and booth guides" pad="flush">
				{#if data.guides.length}
					<ul class="ui-list">
						{#each data.guides as g (g.id)}
							<ListRow title={g.title} meta={g.summary || undefined} href="/wiki/{g.slug}" />
						{/each}
					</ul>
				{:else}
					<p class="calm">
						Guides for the band and the booth will be here: soundcheck, monitors, lyrics and cues.
					</p>
				{/if}
				{#if data.canEditGuides}
					<p class="more"><a href="/admin/wiki">Edit the guides</a></p>
				{/if}
			</Card>

			{#if data.courses.length}
				<Card title="Band and booth course" pad="flush">
					<ul class="ui-list">
						{#each data.courses as c (c.slug)}
							<ListRow
								title={c.title}
								meta="{c.lessons} {c.lessons === 1 ? 'lesson' : 'lessons'}, with a short quiz"
								href="/my/learn/c/{c.slug}"
							/>
						{/each}
					</ul>
				</Card>
			{/if}

			<Card tone="sky" title="Churchfront" level={2}>
				<div class="stack">
					<p class="cf">
						Short video lessons on sound, cameras, streaming and more. Crestview has an account and
						there is no limit on seats, so ask a media coordinator for an invite if you do not have
						one.
					</p>
					<div>
						<Button href="https://churchfront.com" variant="secondary" iconEnd="external">
							Open Churchfront
						</Button>
					</div>
				</div>
			</Card>
		</div>
	</div>
</div>

<style>
	.calm {
		margin: 0;
		padding: var(--s-4) var(--s-5);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.more {
		margin: 0;
		padding: var(--s-3) var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.calm-note {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.cf {
		margin: 0;
		max-width: 62ch;
	}
</style>
