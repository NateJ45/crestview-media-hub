<script lang="ts">
	import BandDisclose from './BandDisclose.svelte';
	// The leaders' side of a band rehearsal (docs/DESIGN.md "Band rehearsals"): set the date, time,
	// place and note (a blank date means no rehearsal), order the run (songs of the setlist plus free
	// items, Move up and Move down buttons, no drag), and read who has answered and who has learned the
	// set, by first name. Counts and names, never a ranking, nothing red. Every action posts to the
	// sets page and is re-checked on the server (`band.manage`).
	import { enhance } from '$app/forms';
	import { Button, Field, Hidden } from '#lib/components/ui/index.js';
	import type { Rehearsal, RunItem } from '#lib/band-rehearsal.js';

	let {
		serviceKey,
		rehearsal,
		items,
		songs,
		responses,
		learned,
		seated
	}: {
		serviceKey: string;
		rehearsal: Rehearsal | null;
		items: RunItem[];
		/** The service's setlist rows, to add to the run order. */
		songs: { id: number; title: string }[];
		responses: { yes: string[]; no: string[]; notYet: string[] };
		learned: string[];
		/** How many people hold a seat on the service. */
		seated: number;
	} = $props();

	// Songs not in the run order yet (song items read the setlist live).
	const inOrder = $derived(new Set(items.map((i) => i.setlistId)));
	const addable = $derived(songs.filter((s) => !inOrder.has(s.id)));
</script>

<BandDisclose
	tour="band-rehearsal"
	label={rehearsal ? 'Rehearsal: change it or the run order' : 'Add a rehearsal'}
>
	<form method="POST" action="?/setRehearsal" use:enhance class="stack">
		<Hidden fields={{ serviceKey }} />
		<Field
			type="date"
			id={`rh-date-${serviceKey}`}
			name="date"
			label="Rehearsal day"
			hint="Leave blank if there is no rehearsal."
			value={rehearsal?.date ?? ''}
			optional
		/>
		<Field
			type="time"
			id={`rh-time-${serviceKey}`}
			name="time"
			label="Time"
			value={rehearsal?.time ?? ''}
			optional
		/>
		<Field
			id={`rh-place-${serviceKey}`}
			name="place"
			label="Place"
			value={rehearsal?.place ?? ''}
			max={120}
			optional
		/>
		<Field
			type="textarea"
			id={`rh-note-${serviceKey}`}
			name="note"
			label="Note"
			value={rehearsal?.note ?? ''}
			rows={2}
			max={300}
			optional
		/>
		<Button type="submit" variant="secondary">Save rehearsal</Button>
	</form>

	{#if rehearsal}
		<h4 class="band-rehearsal-sub">Run order</h4>
		{#if items.length === 0}
			<p class="band-note band-dim">Nothing in the run order yet.</p>
		{/if}
		<ol class="band-list">
			{#each items as item, n (item.id)}
				<li>
					<span>
						{n + 1}. {item.title}
						{#if item.kind === 'free'}<span class="band-dim"> (all together)</span>{/if}
					</span>
					<span class="band-inline">
						<form method="POST" action="?/runMove" use:enhance>
							<Hidden fields={{ serviceKey, id: String(item.id), dir: 'up' }} />
							<Button type="submit" variant="quiet" size="sm" disabled={n === 0}>
								Move up<span class="visually-hidden"> {item.title}</span>
							</Button>
						</form>
						<form method="POST" action="?/runMove" use:enhance>
							<Hidden fields={{ serviceKey, id: String(item.id), dir: 'down' }} />
							<Button type="submit" variant="quiet" size="sm" disabled={n === items.length - 1}>
								Move down<span class="visually-hidden"> {item.title}</span>
							</Button>
						</form>
						<form method="POST" action="?/runRemove" use:enhance>
							<Hidden fields={{ serviceKey, id: String(item.id) }} />
							<Button type="submit" variant="quiet" size="sm">
								Take off<span class="visually-hidden"> {item.title}</span>
							</Button>
						</form>
					</span>
				</li>
			{/each}
		</ol>
		{#if addable.length}
			<form method="POST" action="?/runAdd" use:enhance class="band-inline">
				<Hidden fields={{ serviceKey, kind: 'song' }} />
				<Button type="submit" variant="secondary" size="sm" name="all" value="yes">
					Add all the songs
				</Button>
			</form>
			<form method="POST" action="?/runAdd" use:enhance class="stack">
				<Hidden fields={{ serviceKey, kind: 'song' }} />
				<Field
					type="select"
					id={`rh-song-${serviceKey}`}
					name="setlistId"
					label="Add one song"
					value=""
					options={[
						{ value: '', label: 'Pick a song' },
						...addable.map((s) => ({ value: String(s.id), label: s.title }))
					]}
				/>
				<Button type="submit" variant="secondary" size="sm">Add song</Button>
			</form>
		{/if}
		<form method="POST" action="?/runAdd" use:enhance class="stack">
			<Hidden fields={{ serviceKey, kind: 'free' }} />
			<Field
				id={`rh-free-${serviceKey}`}
				name="title"
				label="Add something else"
				hint="For example: sound check, run transitions."
				max={80}
			/>
			<Button type="submit" variant="secondary" size="sm">Add to the run order</Button>
		</form>

		<h4 class="band-rehearsal-sub">Answers</h4>
		{#if responses.yes.length}
			<p class="band-note">Will be there: {responses.yes.join(', ')}.</p>
		{/if}
		{#if responses.no.length}
			<p class="band-note">Can't make it: {responses.no.join(', ')}.</p>
		{/if}
		{#if responses.notYet.length}
			<p class="band-note band-dim">Not yet answered: {responses.notYet.join(', ')}.</p>
		{/if}
	{/if}

	{#if learned.length}
		<p class="band-note band-dim">
			Learned the set: {learned.join(', ')} ({learned.length} of {seated} on the service).
		</p>
	{:else if seated}
		<p class="band-note band-dim">Nobody has ticked "I've learned the set" yet.</p>
	{/if}
</BandDisclose>

<style>
	.band-rehearsal-sub {
		margin: var(--s-3) 0 var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
</style>
