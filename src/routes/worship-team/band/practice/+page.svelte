<script lang="ts">
	// This week's songs: the band's practice page. One card per Sunday, the playlist as the one lead
	// action (a pattern from Suno's and YouTube Music's playlist screens), then the songs in order
	// with key, tempo and links on a quiet line under the title. Links only: never lyrics or charts.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { Badge, Button, Card, EmptyState, Hidden, PageHeader } from '#lib/components/ui/index.js';
	import BandPage from '#lib/components/band/BandPage.svelte';
	import BandTabs from '#lib/components/band/BandTabs.svelte';
	import RehearsalBlock from '#lib/components/band/RehearsalBlock.svelte';
	import { fmtDay } from '#lib/admin-format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// "Learned the set" and the choir answer show at once (DESIGN.md "Saves that show at once").
	const learned = new Overlay<boolean>();
	const choir = new Overlay<string | null>();
	const choirAnswer = (f: FormData) => {
		const a = f.get('answer');
		return a === 'yes' || a === 'no' ? a : null;
	};
</script>

<svelte:head><title>Band · This week's songs · Crestview Media &amp; Worship</title></svelte:head>

<BandPage>
	<PageHeader title="Band" lede="This week's songs, the playlist and what to practise." />
	<BandTabs />
	{#if form?.message}<p class="adm-meta" role="status">{form.message}</p>{/if}

	{#if data.days.length === 0}
		<EmptyState title="No band Sundays yet" icon="calendar">
			The worship leader sets these up. The songs show here once they do.
		</EmptyState>
	{/if}

	{#each data.days as d (d.key)}
		<Card title={`${fmtDay(d.date)}, ${d.label}`}>
			<dl class="band-facts">
				{#if d.theme}
					<div>
						<dt>Series</dt>
						<dd>{d.theme}</dd>
					</div>
				{/if}
				{#if d.readings.length}
					<div>
						<dt>Readings</dt>
						<dd>{d.readings.join(', ')}</dd>
					</div>
				{/if}
				{#if d.rehearsalAt && !d.rehearsal}
					<div>
						<dt>Rehearsal</dt>
						<dd>{d.rehearsalAt}</dd>
					</div>
				{/if}
				{#if d.callTime}
					<div>
						<dt>Sunday call</dt>
						<dd>{d.callTime}</dd>
					</div>
				{/if}
			</dl>

			{#if d.rehearsal}
				<RehearsalBlock
					serviceKey={d.key}
					rehearsal={d.rehearsal.when}
					items={d.rehearsal.items}
					answer={d.rehearsal.answer}
					canAnswer={d.mySeat}
				/>
			{/if}

			{#if d.playlistUrl}
				<p class="band-note">
					<Button href={d.playlistUrl} icon="play" variant="primary">
						Open the playlist on Spotify
					</Button>
				</p>
			{/if}

			{#if d.songs.length === 0}
				<p class="band-note band-dim">No songs yet. The worship leader adds them.</p>
			{:else}
				<ol class="band-list">
					{#each d.songs as song, i (song.id)}
						<li>
							<div>
								<p class="band-lead">{i + 1}. {song.title}</p>
								<p class="band-inline">
									{#if song.songKey}<Badge tone="info">Key {song.songKey}</Badge>{/if}
									{#if song.keyDiffers}
										<Badge tone="warn">Recording is in {song.origKey}</Badge>
									{/if}
									{#if song.bpm}<Badge>{song.bpm} bpm</Badge>{/if}
									{#if song.myKey}<Badge tone="ok">Your key {song.myKey}</Badge>{/if}
								</p>
								{#if song.chartUrl || song.recordingUrl}
									<p class="band-note band-dim">
										{#if song.recordingUrl}
											<a href={song.recordingUrl} rel="noopener noreferrer" target="_blank">
												Recording
											</a>
										{/if}
										{#if song.recordingUrl && song.chartUrl}
											·
										{/if}
										{#if song.chartUrl}
											<a href={song.chartUrl} rel="noopener noreferrer" target="_blank">Chart</a>
										{/if}
									</p>
								{/if}
								{#if song.notes}
									<p class="band-note band-dim">{song.notes}</p>
								{/if}
							</div>
						</li>
					{/each}
				</ol>
			{/if}

			{#if d.mySeat && d.songs.length}
				{@const mine = learned.shown(d.key, d.learned.mine)}
				<form
					method="POST"
					action="?/learned"
					use:busyEnhance={learned.enhance(d.key, !mine)}
					class="band-sheet"
				>
					<Hidden fields={{ serviceKey: d.key, on: mine ? 'no' : 'yes' }} />
					<Button type="submit" variant={mine ? 'secondary' : 'primary'}>
						{mine ? 'Take back "I\'ve learned the set"' : "I've learned the set"}
					</Button>
				</form>
			{/if}

			{#if data.onChoir}
				{@const sang = choir.shown(d.date, d.choirAnswer ?? null)}
				<form
					method="POST"
					action="?/sing"
					use:busyEnhance={choir.enhance(d.date, choirAnswer)}
					class="band-sheet"
				>
					<Hidden fields={{ date: d.date }} />
					<p class="band-note">Can you sing with the choir this Sunday?</p>
					<div class="band-inline">
						<Button
							type="submit"
							name="answer"
							value="yes"
							variant={sang === 'yes' ? 'primary' : 'secondary'}
						>
							Yes, I can
						</Button>
						<Button
							type="submit"
							name="answer"
							value="no"
							variant={sang === 'no' ? 'primary' : 'secondary'}
						>
							I can't
						</Button>
						{#if sang}
							<Button type="submit" name="answer" value="clear" variant="quiet">Take back</Button>
						{/if}
					</div>
				</form>
			{/if}
		</Card>
	{/each}
</BandPage>
