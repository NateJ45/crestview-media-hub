<script lang="ts">
	// The Creative Sunday brief: times and who is on, the shoots and their shot spots, the field
	// cards, where to upload and by when. DESIGN.md "Creative home and Sunday brief".
	import { serviceName } from '#lib/catalog.js';
	import { Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { shortDate } from '#lib/team.js';
	import { spotMapHref } from '#lib/shot-spots.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const b = $derived(data.brief);
	const word = (job: 'photo' | 'video') => (job === 'photo' ? 'Photo' : 'Video');
	// Your own job's card first.
	const crew = $derived([...b.crew].sort((x, y) => Number(y.you) - Number(x.you)));
</script>

<svelte:head><title>This Sunday · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="This Sunday"
		lede={b.date ? `The Creative brief for ${shortDate(b.date)}.` : 'The Creative brief.'}
	/>
	{#if !b.date}
		<Card>
			<EmptyState title="No service is on the rota yet" icon="calendar">
				When one is, its times and shoots show here.
			</EmptyState>
		</Card>
	{:else}
		<Card title="Times and who is on" pad="flush">
			<ul class="ui-list">
				{#each b.times as t (t.name)}
					<ListRow sem="services" title={`${serviceName(t.name)} service`} meta={t.time} />
				{/each}
				{#if b.note}<ListRow sem="services" title="Special service" meta={b.note} />{/if}
				{#each crew as c (c.job)}
					<ListRow
						sem={`job-${c.job}`}
						title={word(c.job)}
						meta={c.you ? 'You' : c.name || 'Nobody named'}
					/>
				{/each}
			</ul>
		</Card>

		{#each b.shoots as s (s.id)}
			<Card title={s.title} pad="flush">
				<ul class="ui-list">
					<ListRow
						sem="shoots"
						title="Shot list"
						meta={s.shots.length
							? s.shots.slice(0, 4).join(', ')
							: [s.start, s.place].filter(Boolean).join(', ')}
						href={`/my/shoots?open=${encodeURIComponent(s.id)}`}
					/>
					{#if s.spots}
						<ListRow
							sem="shoots"
							title="Shot spots"
							meta={s.spots.spots.map((x) => x.name).join(', ')}
							href={spotMapHref(s.spots.mapId)}
						/>
					{/if}
					<ListRow
						sem="shoots"
						title={s.albumUrl ? 'Upload here' : 'No upload link yet'}
						meta={s.uploadBy ? `Upload by ${shortDate(s.uploadBy)}` : 'No upload date set'}
						href={s.albumUrl ?? undefined}
					/>
				</ul>
			</Card>
		{/each}

		<Card title="Cards and spots" pad="flush">
			<ul class="ui-list">
				{#each crew as c (c.job)}
					<ListRow
						sem="shoots"
						title={`${word(c.job)} field card`}
						meta="Settings and steps to copy"
						href={`/my/shoots/card/${c.job}`}
					/>
				{/each}
				<ListRow
					sem="shoots"
					title="Shot spot maps"
					meta="Where to stand in each room"
					href="/my/shoots/spots"
				/>
				{#if !b.shoots.length}
					<ListRow
						sem="shoots"
						title="Uploading"
						meta="No shoot is set for this day, so there is no upload link or date here."
						href="/my/shoots"
					/>
				{/if}
				<ListRow
					sem="help"
					title="Something's wrong?"
					meta="Your kit bag and Creative help"
					href="/my/help/creative"
				/>
				{#if data.booth}
					<ListRow
						sem="gear"
						title="The booth's This Sunday"
						meta="Team, order of service and checklist"
						href="/my/this-sunday?view=booth"
					/>
				{/if}
			</ul>
		</Card>
	{/if}
</div>
