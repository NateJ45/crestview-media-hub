<script lang="ts">
	// Setlists: each needed service's songs in order. Everyone reads; you set your own key and tick
	// "I've learned the set"; the worship leader adds, edits, orders and takes off songs.
	import { enhance } from '$app/forms';
	import { Button, Card, EmptyState, Field, Hidden, PageHeader } from '#lib/components/ui/index.js';
	import BandPage from '#lib/components/band/BandPage.svelte';
	import BandTabs from '#lib/components/band/BandTabs.svelte';
	import RehearsalDesk from '#lib/components/band/RehearsalDesk.svelte';
	import { serviceWords } from '#lib/components/band/band-format.js';
	import { fmtDay } from '#lib/admin-format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Band · Setlists · Crestview Media &amp; Worship</title></svelte:head>

<BandPage>
	<PageHeader title="Band" lede="The songs for each Sunday, with keys, tempo and links." />
	<BandTabs />
	{#if form?.message}<p class="adm-meta" role="status">{form.message}</p>{/if}

	{#if data.services.length === 0}
		<EmptyState title="No band Sundays yet" icon="calendar">
			The worship leader sets these up. Setlists show here once they do.
		</EmptyState>
	{/if}

	{#if data.manage}
		<datalist id="band-titles">
			{#each data.titles as t (t)}<option value={t}></option>{/each}
		</datalist>
	{/if}

	{#each data.services as s (s.key)}
		<Card title={`${fmtDay(s.date)}, ${serviceWords(s.kind, s.name)}`}>
			{#if s.songs.length === 0}
				<p class="band-note">No songs yet.</p>
			{/if}
			<ul class="band-list">
				{#each s.songs as song, i (song.id)}
					<li>
						<div>
							<p class="band-lead">
								{i + 1}. {song.title}
							</p>
							<p class="band-note band-dim">
								{[song.songKey && `Key ${song.songKey}`, song.bpm && `${song.bpm} bpm`]
									.filter(Boolean)
									.join(' · ') || 'No key or tempo yet'}
								{#if song.chartUrl}
									· <a href={song.chartUrl} rel="noopener noreferrer" target="_blank">Chart</a>
								{/if}
								{#if song.recordingUrl}
									· <a href={song.recordingUrl} rel="noopener noreferrer" target="_blank">
										Recording
									</a>
								{/if}
							</p>
							{#if song.origKey || song.notes}
								<p class="band-note band-dim">
									{[song.origKey && `Recording in ${song.origKey}`, song.notes && 'Has notes']
										.filter(Boolean)
										.join(' · ')}
								</p>
							{/if}
							{#if song.keys.length}
								<p class="band-note band-dim">
									Keys: {song.keys
										.map((k) => `${k.first} ${k.songKey}${k.mine ? ' (you)' : ''}`)
										.join(', ')}
								</p>
							{/if}
						</div>
						{#if s.mySeat || data.manage}
							<form method="POST" action="?/myKey" use:enhance class="band-inline">
								<Hidden fields={{ id: String(song.id) }} />
								<Field
									id={`key-${song.id}`}
									name="songKey"
									label="My key"
									value={song.myKey}
									max={3}
								/>
								<Button type="submit" variant="secondary" size="sm">Save my key</Button>
							</form>
						{/if}
						{#if data.manage}
							<div class="band-inline">
								<form method="POST" action="?/move" use:enhance>
									<Hidden fields={{ serviceKey: s.key, id: String(song.id), dir: 'up' }} />
									<Button type="submit" variant="quiet" size="sm" disabled={i === 0}>
										Move up
									</Button>
								</form>
								<form method="POST" action="?/move" use:enhance>
									<Hidden fields={{ serviceKey: s.key, id: String(song.id), dir: 'down' }} />
									<Button
										type="submit"
										variant="quiet"
										size="sm"
										disabled={i === s.songs.length - 1}
									>
										Move down
									</Button>
								</form>
								<form method="POST" action="?/remove" use:enhance>
									<Hidden fields={{ serviceKey: s.key, id: String(song.id) }} />
									<Button type="submit" variant="quiet" size="sm">Take off</Button>
								</form>
							</div>
							<details class="band-sheet">
								<summary>Edit {song.title}</summary>
								<form method="POST" action="?/save" use:enhance class="stack">
									<Hidden fields={{ serviceKey: s.key, id: String(song.id) }} />
									<Field
										id={`t-${song.id}`}
										name="title"
										label="Song"
										value={song.title}
										max={120}
										list="band-titles"
									/>
									<Field
										id={`k-${song.id}`}
										name="songKey"
										label="Key"
										value={song.songKey}
										max={3}
									/>
									<Field
										id={`b-${song.id}`}
										name="bpm"
										label="Tempo (bpm)"
										value={song.bpm ? String(song.bpm) : ''}
										max={3}
									/>
									<Field
										id={`o-${song.id}`}
										name="origKey"
										label="Key of the recording"
										value={song.origKey}
										max={3}
									/>
									<Field
										id={`n-${song.id}`}
										name="notes"
										label="Notes: song map, who plays where (no lyrics)"
										value={song.notes}
										max={600}
									/>
									<Field
										type="url"
										id={`c-${song.id}`}
										name="chartUrl"
										label="Chart link"
										value={song.chartUrl}
										max={300}
									/>
									<Field
										type="url"
										id={`r-${song.id}`}
										name="recordingUrl"
										label="Recording link"
										value={song.recordingUrl}
										max={300}
									/>
									<Button type="submit" variant="secondary">Save song</Button>
								</form>
							</details>
						{/if}
					</li>
				{/each}
			</ul>

			{#if data.manage}
				<details class="band-sheet">
					<summary>
						{s.playlistUrl ? 'Change the Spotify playlist' : 'Add the Spotify playlist'}
					</summary>
					<form method="POST" action="?/playlist" use:enhance class="stack">
						<Hidden fields={{ serviceKey: s.key }} />
						<Field
							type="url"
							id={`pl-${s.key}`}
							name="playlistUrl"
							label="Spotify playlist link (leave blank to take it off)"
							value={s.playlistUrl}
							max={300}
						/>
						<Button type="submit" variant="secondary">Save playlist</Button>
					</form>
				</details>
			{/if}
			{#if s.mySeat && s.songs.length}
				<form method="POST" action="?/learned" use:enhance class="band-sheet">
					<Hidden fields={{ serviceKey: s.key, on: s.learned.mine ? 'no' : 'yes' }} />
					<Button type="submit" variant={s.learned.mine ? 'secondary' : 'primary'}>
						{s.learned.mine ? 'Take back "I\'ve learned the set"' : "I've learned the set"}
					</Button>
				</form>
			{/if}
			{#if data.manage && s.responses}
				<RehearsalDesk
					serviceKey={s.key}
					rehearsal={s.rehearsal?.rehearsal ?? null}
					items={s.rehearsal?.items ?? []}
					songs={s.songs.map((x) => ({ id: x.id, title: x.title }))}
					responses={s.responses}
					learned={s.learned.names}
					seated={s.seated}
				/>
			{/if}
			{#if s.learned.names.length}
				<p class="band-note band-dim">Learned the set: {s.learned.names.join(', ')}</p>
			{/if}

			{#if data.manage}
				<details class="band-sheet">
					<summary>Add a song</summary>
					<form method="POST" action="?/save" use:enhance class="stack">
						<Hidden fields={{ serviceKey: s.key }} />
						<Field id={`nt-${s.key}`} name="title" label="Song" max={120} list="band-titles" />
						<Field id={`nk-${s.key}`} name="songKey" label="Key" max={3} />
						<Field id={`no-${s.key}`} name="origKey" label="Key of the recording" max={3} />
						<Field id={`nb-${s.key}`} name="bpm" label="Tempo (bpm)" max={3} />
						<Field
							id={`nn-${s.key}`}
							name="notes"
							label="Notes: song map, who plays where (no lyrics)"
							max={600}
						/>
						<Field type="url" id={`nc-${s.key}`} name="chartUrl" label="Chart link" max={300} />
						<Field
							type="url"
							id={`nr-${s.key}`}
							name="recordingUrl"
							label="Recording link"
							max={300}
						/>
						<Button type="submit" variant="secondary">Add song</Button>
					</form>
				</details>
			{/if}
		</Card>
	{/each}
</BandPage>
