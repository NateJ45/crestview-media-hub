<script lang="ts">
	// One item as the team reads it, in the page's side panel: what it is, who leads, the notes, what
	// each booth job does there, the planner's own words and the song's links. Whatever this person
	// may not read never reached the page, so a part with nothing in it is simply not drawn.
	import Icon from '#lib/components/Icon.svelte';
	import ItemWords from '#lib/components/team/ItemWords.svelte';
	import { kindLabel } from '#lib/content/order.js';
	import { JOB_ICON, JOB_NAMES, KIND_ICON } from '#lib/cue-grid.js';
	import type { OrderLine } from '#lib/order-rows.js';
	import type { MusicView } from '#lib/music.js';
	import MusicList from '#lib/components/music/MusicList.svelte';
	import type { OrderSong } from '#lib/service-page.js';
	import type { JobTone } from '#lib/team.js';
	import ItemWalk from './ItemWalk.svelte';

	let {
		line,
		total,
		jobs,
		mine,
		song = null,
		music = [],
		onstep
	}: {
		line: OrderLine;
		total: number;
		jobs: JobTone[];
		mine: JobTone[];
		song?: OrderSong | null;
		/** Its charts, lyrics and recordings this person may open. */
		music?: MusicView[];
		onstep: (by: 1 | -1) => void;
	} = $props();

	const cued = $derived(
		[...mine, ...jobs.filter((j) => !mine.includes(j))].filter((j) => line.cues[j])
	);
	const facts = $derived(
		[
			{ name: 'Start', value: line.start },
			{ name: 'Length', value: line.length },
			{ name: 'Key', value: line.key },
			{ name: 'Leads', value: line.who },
			{ name: 'Part of the service', value: line.section },
			{ name: 'Tempo', value: song?.detail?.bpm ? `${song.detail.bpm} bpm` : '' },
			{ name: 'Your key', value: song?.detail?.myKey ?? '' }
		].filter((f) => f.value)
	);
</script>

<div class="item">
	<ItemWalk index={line.n - 1} {total} {onstep} />
	<p class="kind" style:--k="var(--k-{line.kind})">
		<Icon name={KIND_ICON[line.kind]} size={18} stroke={2.2} />{kindLabel(line.kind)}
	</p>
	{#if line.detail}<p class="detail">{line.detail}</p>{/if}
	<dl>
		{#each facts as f (f.name)}
			<div>
				<dt>{f.name}</dt>
				<dd>{f.value}</dd>
			</div>
		{/each}
	</dl>
	{#if music.length}
		<section>
			<h3>Music</h3>
			<MusicList files={music} song={line.title} label="Music for {line.title}" />
		</section>
	{/if}
	{#if line.notes.length || song?.detail?.notes}
		<section>
			<h3>Notes</h3>
			{#each line.notes as n (n.team)}<p><b>{n.team}:</b> {n.text}</p>{/each}
			{#if song?.detail?.notes}<p class="song-notes">{song.detail.notes}</p>{/if}
		</section>
	{/if}
	{#if cued.length}
		<section>
			<h3>What each job does here</h3>
			<ul>
				{#each cued as j (j)}
					<li style:--jc="var(--{j})">
						<Icon name={JOB_ICON[j]} size={18} stroke={2.2} />
						<span>
							<b>{JOB_NAMES[j]}</b>{mine.includes(j) ? ' (your job)' : ''}<br />{line.cues[j]}
						</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if song?.detail && (song.detail.chartUrl || song.detail.recordingUrl)}
		<p class="links">
			{#if song.detail.chartUrl}
				<a href={song.detail.chartUrl} rel="noreferrer noopener" target="_blank">
					<Icon name="external" size={16} />Chart
				</a>
			{/if}
			{#if song.detail.recordingUrl}
				<a href={song.detail.recordingUrl} rel="noreferrer noopener" target="_blank">
					<Icon name="external" size={16} />Recording
				</a>
			{/if}
		</p>
	{/if}
	{#key line.id}<ItemWords words={line.words} chart={line.chart} />{/key}
</div>

<style>
	.item,
	section,
	dl {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.item {
		gap: var(--s-4);
	}
	p,
	dl,
	dd,
	h3,
	ul {
		margin: 0;
	}
	p,
	dd {
		overflow-wrap: anywhere;
	}
	.kind {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
	}
	.kind > :global(svg) {
		color: var(--k);
	}
	.detail {
		color: var(--ink2);
	}
	dl div {
		display: grid;
		grid-template-columns: 8.5rem minmax(0, 1fr);
		gap: var(--s-3);
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	h3 {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.song-notes {
		white-space: pre-line;
	}
	ul {
		display: grid;
		gap: var(--s-3);
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
	}
	li > :global(svg) {
		flex: none;
		margin-top: var(--s-h);
		color: var(--jc);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
	}
	.links a {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		color: var(--acc);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
</style>
