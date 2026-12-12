<script lang="ts">
	// Worship overview: who is on the booth this Sunday for each service (first names), the
	// order of service and this week's worship documents, worship news, and the Band and booth
	// guides and course. One lead element per screen: the services. Read only.
	import WorshipDocs from '#lib/components/WorshipDocs.svelte';
	import WorshipServices from '#lib/components/team/WorshipServices.svelte';
	import {
		Badge,
		Button,
		Card,
		EmptyState,
		ListRow,
		PageHeader,
		SectionHeader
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

<svelte:head><title>Worship · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title={data.mineBand?.seats.length
			? 'Your Sunday'
			: s.date
				? 'This Sunday'
				: 'No services coming up'}
		lede={s.date
			? data.mineBand?.seats.length
				? 'Your place in the band or choir, the songs, and how the morning runs. The media booth crew is further down.'
				: 'The band and choir, the songs and how the morning runs. The media booth crew is further down.'
			: 'The rota has nothing in the next few weeks.'}
		status={s.date ? longDate(s.date) : undefined}
	>
		{#snippet actions()}
			{#if s.date}
				<Button href="/worship-team/order" icon="list">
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
			{#if data.mineBand?.seats.length}
				<Card
					title="Your next Sundays"
					label="Your band or choir Sundays"
					link={{ href: '/worship-team/band', label: 'My Sundays' }}
				>
					<ul class="ui-list">
						{#each data.mineBand.seats as seat (seat.serviceKey)}
							<ListRow
								title="{shortDay(seat.date)}: {seat.name}"
								meta={[
									seat.callTime ? `Arrive ${seat.callTime}` : '',
									seat.rehearsalAt ? `Rehearsal ${seat.rehearsalAt}` : ''
								]
									.filter(Boolean)
									.join('. ')}
								href="/worship-team/band"
							>
								{#snippet trailing()}
									{#if seat.declined}<Badge>Can't make it</Badge>{:else if seat.confirmed}<Badge
											tone="ok"
										>
											You're there
										</Badge>{:else}<Badge tone="info">To confirm</Badge>{/if}
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				</Card>
				{#if data.mineBand.songs.length}
					<Card
						title="The songs"
						figure={data.mineBand.songs.length}
						pad="flush"
						link={{ href: '/worship-team/band/sets', label: 'All the songs' }}
					>
						<ul class="ui-list">
							{#each data.mineBand.songs as song (song.id)}
								<ListRow title={song.title} meta={song.songKey ? `Key of ${song.songKey}` : ''} />
							{/each}
						</ul>
					</Card>
				{/if}
			{/if}
			{#if !s.date}
				<Card pad="lg" label="No services">
					<EmptyState title="Nothing on the rota yet" icon="calendar">
						When the media leaders add the next Sundays, the services show here.
					</EmptyState>
				</Card>
			{/if}
			{#each data.bandWeek as b (b.label)}
				<Card title="{b.label} band" label="Who is in the band this Sunday">
					<ul class="ui-list">
						{#each b.seats as seat, i (seat.position + i)}
							<ListRow title={seat.first} meta={seat.position} />
						{/each}
					</ul>
				</Card>
			{/each}
			{#each data.playlists as p (p.label)}
				<Card title={`${p.label} playlist`} label="This week's Spotify playlist">
					<p><Button href={p.url} icon="play" variant="secondary">Listen on Spotify</Button></p>
				</Card>
			{/each}
			{#if data.worship}
				<WorshipDocs week={data.worship} orderHref="/worship-team/order" />
			{/if}
			{#if s.date}
				<SectionHeader title="Media booth" lede="Who is on the booth for each service." />
				<WorshipServices services={s.services} {time} />
			{/if}
		</div>

		<div class="rail">
			{#if data.bandLead || (data.signups ?? []).length}
				{@const bl = data.bandLead ?? { short: [], declines: 0, offers: 0, swaps: 0 }}
				{@const fresh = (data.signups ?? []).length}
				{@const waiting = bl.short.length + bl.declines + bl.offers + bl.swaps + fresh}
				<!-- The leaders' band card: what is waiting, each row a link to the band desk, and the
				     desk itself in the header (one link, no dotted run). Calm when nothing waits. -->
				<Card
					title={waiting ? 'Band needs you' : 'Band rota'}
					label="What the band rota needs"
					link={data.bandLead
						? { href: '/admin/worship/band', label: 'Band desk' }
						: { href: '/admin/worship/band/enquiries', label: 'Sign-ups' }}
				>
					{#if waiting}
						<ul class="ui-list">
							{#if fresh}
								<ListRow
									title={`${fresh} new sign-up${fresh === 1 ? '' : 's'}`}
									meta={[...new Set((data.signups ?? []).map((x) => x.jobs))].join('. ')}
									href="/admin/worship/band/enquiries"
								/>
							{/if}
							{#each bl.short as r (r.date + r.kind + r.name)}
								<ListRow
									title={shortDay(r.date)}
									meta={r.needs.length ? `Needs: ${r.needs.join(', ')}` : r.words.join('. ')}
									href={`/admin/worship/band?day=${r.date}`}
								/>
							{/each}
							{#if bl.declines}
								<ListRow
									title={`${bl.declines} ${bl.declines === 1 ? 'person cannot' : 'people cannot'} make a Sunday`}
									href="/admin/worship/band"
								/>
							{/if}
							{#if bl.offers}
								<ListRow
									title={`${bl.offers} offered to fill an open seat`}
									href="/admin/worship/band"
								/>
							{/if}
							{#if bl.swaps}
								<ListRow
									title={`${bl.swaps} swap${bl.swaps === 1 ? '' : 's'} to answer`}
									href="/admin/worship/band"
								/>
							{/if}
						</ul>
						{#if bl.short.length}
							<p class="calm-note more">
								A Sunday needs a worship leader (or lead vocal), a voice and a rhythm instrument
								(keys, acoustic guitar or organ) to count as a band.
							</p>
						{/if}
					{:else if data.bandLead}
						<p class="calm-note">Every band Sunday in the next eight weeks has what it needs.</p>
					{/if}
				</Card>
			{/if}
			<Card
				title="Worship news"
				figure={data.news.unread ? `${data.news.unread} new` : undefined}
				pad="flush"
				link={{ href: '/worship-team/news', label: 'All news' }}
			>
				{#if data.news.items.length}
					<ul class="ui-list">
						{#each data.news.items as n (n.slug)}
							<ListRow title={n.title} meta={day(n.publishedAt)} href="/worship-team/news#{n.slug}">
								{#snippet trailing()}
									{#if n.unread}<Badge tone="info">New</Badge>{/if}
									{#if n.pinned}<Badge tone="warn">Pinned</Badge>{/if}
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				{:else}
					<p class="calm">
						Nothing posted for the worship team yet.{#if data.news.unreadElsewhere}{' '}{data.news
								.unreadElsewhere} new for everyone on the News page.{/if}
					</p>
				{/if}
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

			<Card
				title="Band and booth guides"
				pad="flush"
				link={data.canEditGuides ? { href: '/admin/wiki', label: 'Edit the guides' } : undefined}
			>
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

			<!-- One row, not a block of words (2026-12-05 polish): the invite line is its detail. -->
			<Card title="Churchfront" pad="flush">
				<ul class="ui-list">
					<ListRow
						title="Video lessons on sound, cameras and streaming"
						meta="No limit on seats: ask a media leader for an invite"
						href="https://churchfront.com"
					/>
				</ul>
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
</style>
