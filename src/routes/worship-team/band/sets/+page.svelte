<script lang="ts">
	// Setlists: each needed service's songs in order. Everyone reads; you set your own key and tick
	// "I've learned the set". A leader (`band.manage`) reads the same cards and presses Edit
	// (`?edit=1`, read here, never in the load) to add, change, order and take off songs on them:
	// one page, like the full rota (DESIGN.md "Band pages"). Each song has a row menu with the
	// chart, the recording and, for a leader, the same moves its buttons make.
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import { menuAction } from '#lib/forms/enhance.js';
	import { viewParam } from '#lib/view-param.js';
	import { Button, Card, EmptyState, Field, Hidden, PageHeader } from '#lib/components/ui/index.js';
	import BandPage from '#lib/components/band/BandPage.svelte';
	import BandTabs from '#lib/components/band/BandTabs.svelte';
	import BandDisclose from '#lib/components/band/BandDisclose.svelte';
	import RehearsalDesk from '#lib/components/band/RehearsalDesk.svelte';
	import { serviceWords } from '#lib/components/band/band-format.js';
	import { fmtDay } from '#lib/admin-format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const editing = $derived(data.manage && viewParam(page.url, 'edit', ['1'] as const, '') === '1');
	function setEdit(on: boolean) {
		const u = new URL(page.url.href);
		if (on) u.searchParams.set('edit', '1');
		else u.searchParams.delete('edit');
		goto(u.search || u.pathname, { replace: true, reset: false });
	}
	const facts = (song: { songKey: string; bpm: number | null }) =>
		[song.songKey && `Key ${song.songKey}`, song.bpm && `${song.bpm} bpm`]
			.filter(Boolean)
			.join(', ') || 'No key or tempo yet';
</script>

<svelte:head><title>Band · Setlists · Crestview Media &amp; Worship</title></svelte:head>

<BandPage>
	<PageHeader
		title="Band"
		lede={editing
			? 'Change the songs on each Sunday. Each save goes straight onto the setlist.'
			: 'The songs for each Sunday, with keys, tempo and links.'}
	>
		{#snippet actions()}
			{#if data.manage}
				<!-- Leaders change the setlists where they read them: one switch, the same cards. -->
				<Button
					variant={editing ? 'primary' : 'secondary'}
					icon={editing ? 'check' : 'edit'}
					aria-pressed={editing}
					onclick={() => setEdit(!editing)}
				>
					{editing ? 'Done' : 'Edit setlists'}
				</Button>
			{/if}
		{/snippet}
	</PageHeader>
	<BandTabs />
	{#if form?.message}<p class="adm-meta" role="status">{form.message}</p>{/if}

	{#if data.services.length === 0}
		<EmptyState title="No band Sundays yet" icon="calendar">
			{#if data.manage}
				Set up the band Sundays on the band desk and their setlists show here.
			{:else}
				The worship leader sets these up. Setlists show here once they do.
			{/if}
		</EmptyState>
	{/if}

	{#if editing}
		<datalist id="band-titles">
			{#each data.titles as t (t)}<option value={t}></option>{/each}
		</datalist>
	{/if}

	{#each data.services as s (s.key)}
		<Card title={`${fmtDay(s.date)}, ${serviceWords(s.kind, s.name)}`}>
			{#if s.songs.length === 0}
				<p class="band-note">
					{editing
						? 'No songs yet: add the first below.'
						: data.manage
							? 'No songs yet. Press Edit setlists to add them.'
							: 'No songs yet.'}
				</p>
			{/if}
			<ul class="band-list">
				{#each s.songs as song, i (song.id)}
					<li
						use:contextMenu={() => ({
							label: song.title,
							groups: [
								[
									!!song.chartUrl && {
										label: 'Open the chart',
										icon: 'external',
										href: song.chartUrl,
										newTab: true
									},
									!!song.recordingUrl && {
										label: 'Open the recording',
										icon: 'play',
										href: song.recordingUrl,
										newTab: true
									}
								],
								data.manage && [
									!editing && {
										label: 'Edit setlists',
										icon: 'edit',
										onselect: () => setEdit(true)
									},
									i > 0 && {
										label: 'Move up',
										icon: 'arrow-up',
										onselect: () =>
											menuAction('?/move', { serviceKey: s.key, id: String(song.id), dir: 'up' })
									},
									i < s.songs.length - 1 && {
										label: 'Move down',
										icon: 'arrow-down',
										onselect: () =>
											menuAction('?/move', { serviceKey: s.key, id: String(song.id), dir: 'down' })
									}
								],
								data.manage && [
									{
										label: 'Take off',
										danger: true,
										onselect: () =>
											menuAction('?/remove', { serviceKey: s.key, id: String(song.id) })
									}
								]
							]
						})}
					>
						<div>
							<p class="band-lead">
								{i + 1}. {song.title}
							</p>
							<p class="band-note band-dim">{facts(song)}</p>
							{#if song.chartUrl || song.recordingUrl}
								<p class="band-note band-inline">
									{#if song.chartUrl}
										<a href={song.chartUrl} rel="noopener noreferrer" target="_blank">Chart</a>
									{/if}
									{#if song.recordingUrl}
										<a href={song.recordingUrl} rel="noopener noreferrer" target="_blank">
											Recording
										</a>
									{/if}
								</p>
							{/if}
							{#if song.origKey || song.notes}
								<p class="band-note band-dim">
									{[song.origKey && `Recording in ${song.origKey}`, song.notes && 'Has notes']
										.filter(Boolean)
										.join(', ')}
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
						{#if s.mySeat || editing}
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
						{#if editing}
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
							<BandDisclose label={`Edit ${song.title}`}>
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
							</BandDisclose>
						{/if}
					</li>
				{/each}
			</ul>

			{#if editing}
				<BandDisclose
					label={s.playlistUrl ? 'Change the Spotify playlist' : 'Add the Spotify playlist'}
				>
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
				</BandDisclose>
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

			{#if editing}
				<BandDisclose label="Add a song">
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
				</BandDisclose>
			{/if}
		</Card>
	{/each}
</BandPage>
