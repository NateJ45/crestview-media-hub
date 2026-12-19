<script lang="ts">
	// One item of the order, opened from its row in the page's side panel (DESIGN.md "The order
	// list"). Every field is one line with a limit, so there is nowhere to put a verse. The arrows
	// walk the order without closing; Move up and Move down are the buttons a drag would need. "At"
	// ticks the services of the day it belongs to. A song is picked from the hub's song list and
	// shows its key: the band's setlist key when the song is on it, else the key typed here.
	import type { Snippet } from 'svelte';
	import { Button, Field } from '#lib/components/ui/index.js';
	import { KINDS, type ItemKind } from '#lib/content/order.js';
	import { cleanSongKey, SERVICE_ORDER_LIMITS, type ServiceItem } from '#lib/service-order.js';
	import { lengthWords, parseLength, type EditorSetlistSong } from '#lib/service-order-edit.js';
	import { songLinks } from '#lib/order-typing.js';
	import ItemWalk from './ItemWalk.svelte';

	let {
		item,
		index,
		total,
		sections,
		songs,
		setlist,
		people,
		problems = {},
		setlistEdit,
		bandPlays,
		addingToSetlist = false,
		times = [],
		music,
		ontime,
		onchange,
		onstep,
		onmove,
		onremove,
		onsetlist
	}: {
		item: ServiceItem;
		/** Place among the drawn items, from 0. */
		index: number;
		total: number;
		sections: string[];
		songs: { id: string; title: string }[];
		setlist: EditorSetlistSong[];
		people: string[];
		/** The checker's words for this item, by field. */
		problems?: Record<string, string>;
		setlistEdit: boolean;
		/** The band plays this service (so a song can be on its setlist). */
		bandPlays: boolean;
		addingToSetlist?: boolean;
		/** The services of the day and whether the item is in each; empty when there is only one. */
		times?: { key: string; words: string; on: boolean; disabled: boolean; why: string }[];
		/** The song's charts, lyrics and recordings (MusicEdit). */
		music?: Snippet;
		ontime?: (key: string, on: boolean) => void;
		onchange: (next: ServiceItem) => void;
		onstep: (by: 1 | -1) => void;
		onmove: (dir: 'up' | 'down') => void;
		onremove: () => void;
		onsetlist: () => void;
	} = $props();

	const L = SERVICE_ORDER_LIMITS;
	const id = $derived(`oi-${item.id}`);
	const linked = $derived(
		item.setlistId !== null ? (setlist.find((s) => s.id === item.setlistId) ?? null) : null
	);
	const song = $derived(item.kind === 'song');

	// What is typed in the length box stays as typed until it reads as a length.
	let lengthText = $state('');
	let lengthBad = $state(false);
	let keyText = $state('');
	let keyBad = $state(false);
	let shownId = '';
	$effect.pre(() => {
		if (item.id !== shownId) {
			shownId = item.id;
			lengthText = lengthWords(item.length);
			lengthBad = false;
			keyText = item.songKey;
			keyBad = false;
		}
	});

	const set = (patch: Partial<ServiceItem>) => onchange({ ...item, ...patch });
	const val = (e: Event) => (e.currentTarget as HTMLInputElement).value;

	const links = (title: string) => songLinks(title, songs, setlist);

	function setTitle(title: string) {
		set({ title, ...(song ? links(title) : {}) });
	}

	function setKind(kind: ItemKind) {
		set({ kind, ...(kind === 'song' ? links(item.title) : { songId: null, setlistId: null }) });
	}

	function setLength(words: string) {
		lengthText = words;
		const secs = parseLength(words);
		lengthBad = secs === null;
		if (secs !== null && secs !== item.length) set({ length: secs });
	}

	function setKey(words: string) {
		keyText = words;
		const k = cleanSongKey(words);
		keyBad = k === null;
		if (k !== null && k !== item.songKey) set({ songKey: k });
	}

	const note = (team: 'av' | 'worship' | 'creative', v: string) =>
		set({ notes: { ...item.notes, [team]: v } });

	const titles = $derived(
		[...new Set([...setlist.map((s) => s.title), ...songs.map((s) => s.title)])].slice(0, 400)
	);
</script>

<div class="panel">
	<ItemWalk {index} {total} {onstep} />

	<div class="fields">
		<Field
			label={song ? 'Song' : 'Title'}
			id="{id}-title"
			value={item.title}
			max={L.title}
			list={song ? `${id}-songs` : undefined}
			autocomplete="off"
			error={problems.title}
			hint={song ? 'Pick from the song list, or type a new title.' : undefined}
			oninput={(e) => setTitle(val(e))}
		/>
		{#if song}
			<datalist id="{id}-songs">
				{#each titles as t (t)}<option value={t}></option>{/each}
			</datalist>
		{/if}

		<div class="pair">
			<Field
				label="Kind"
				id="{id}-kind"
				type="select"
				value={item.kind}
				options={KINDS.map((k) => ({ value: k.key, label: k.label }))}
				onchange={(e) => setKind(val(e) as ItemKind)}
			/>
			<Field
				label="Length in minutes"
				id="{id}-length"
				value={lengthText}
				inputmode="decimal"
				autocomplete="off"
				error={lengthBad ? 'Like 4 or 4:30, up to 120.' : problems.length}
				oninput={(e) => setLength(val(e))}
			/>
		</div>

		{#if song}
			{#if linked}
				<div class="keyline">
					<span class="k" title="Key">{linked.songKey || 'No key'}</span>
					<span class="quiet">The key comes from the band's setlist.</span>
				</div>
			{:else}
				<div class="pair">
					<Field
						label="Key"
						id="{id}-key"
						value={keyText}
						autocomplete="off"
						placeholder="G"
						optional
						error={keyBad ? 'Like G, Bb, F#m or C.' : problems.songKey}
						oninput={(e) => setKey(val(e))}
					/>
					{#if bandPlays}
						<div class="setlist">
							{#if setlistEdit}
								<Button
									variant="secondary"
									size="sm"
									icon="plus"
									busy={addingToSetlist}
									busyLabel="Adding"
									disabled={!item.title.trim() || keyBad}
									onclick={onsetlist}
								>
									Add to the setlist
								</Button>
							{:else}
								<span class="quiet">Not on the band's setlist yet.</span>
							{/if}
						</div>
					{/if}
				</div>
			{/if}
		{/if}

		{#if music}
			<section class="music" aria-labelledby="{id}-music">
				<h3 id="{id}-music">Music</h3>
				{@render music()}
			</section>
		{/if}

		{#if times.length > 1}
			<fieldset class="times">
				<legend>At</legend>
				{#each times as t (t.key)}
					<label>
						<input
							type="checkbox"
							checked={t.on}
							disabled={t.disabled}
							onchange={(e) => {
								const box = e.currentTarget;
								ontime?.(t.key, box.checked);
								box.checked = t.on;
							}}
						/>
						<span>
							{t.words}{#if t.why}<span class="quiet">{t.why}</span>{/if}
						</span>
					</label>
				{/each}
			</fieldset>
		{/if}

		<Field
			label="Who leads it"
			id="{id}-who"
			value={item.who}
			list="{id}-people"
			autocomplete="off"
			optional
			hint="First name only for a child."
			error={problems.who}
			oninput={(e) => set({ who: val(e) })}
		/>
		<datalist id="{id}-people">
			{#each people as p (p)}<option value={p}></option>{/each}
		</datalist>

		<Field
			label="Where"
			id="{id}-where"
			value={item.where ?? ''}
			max={L.where}
			autocomplete="off"
			optional
			hint="Where they stand, like Pulpit."
			error={problems.where}
			oninput={(e) => set({ where: val(e) })}
		/>

		<Field
			label="Part of the service"
			id="{id}-section"
			value={item.section}
			list="{id}-sections"
			autocomplete="off"
			hint="Items with the same part sit together under its name."
			error={problems.section}
			oninput={(e) => set({ section: val(e) })}
		/>
		<datalist id="{id}-sections">
			{#each sections as s (s)}<option value={s}></option>{/each}
		</datalist>

		<fieldset class="notes">
			<legend>Notes for each team</legend>
			<p class="quiet">One line each. Lyrics and charts go on the song as files, not here.</p>
			<Field
				label="AV Team"
				id="{id}-n-av"
				value={item.notes.av ?? ''}
				max={L.note}
				optional
				error={problems.note_av}
				oninput={(e) => note('av', val(e))}
			/>
			<Field
				label="Worship"
				id="{id}-n-worship"
				value={item.notes.worship ?? ''}
				max={L.note}
				optional
				error={problems.note_worship}
				oninput={(e) => note('worship', val(e))}
			/>
			<Field
				label="Creative"
				id="{id}-n-creative"
				value={item.notes.creative ?? ''}
				max={L.note}
				optional
				error={problems.note_creative}
				oninput={(e) => note('creative', val(e))}
			/>
		</fieldset>
	</div>

	<div class="foot">
		<div class="moves">
			<Button
				variant="secondary"
				size="sm"
				icon="arrow-up"
				disabled={index === 0}
				onclick={() => onmove('up')}
			>
				Move up
			</Button>
			<Button
				variant="secondary"
				size="sm"
				icon="arrow-down"
				disabled={index >= total - 1}
				onclick={() => onmove('down')}
			>
				Move down
			</Button>
		</div>
		<Button variant="quiet" size="sm" icon="trash" onclick={onremove}>Remove</Button>
	</div>
</div>

<style>
	.panel {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.music {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	h3 {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.times {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	.times label {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		cursor: pointer;
	}
	.times input {
		flex: none;
		width: var(--s-6);
		height: var(--s-6);
		margin: 0;
		accent-color: var(--acc);
	}
	.times .quiet {
		display: block;
	}
	.fields {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	legend {
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
		gap: var(--s-4);
		align-items: start;
		min-width: 0;
	}
	.setlist {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		padding-top: var(--s-6);
	}
	.keyline {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.k {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		box-shadow: var(--ring);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.notes {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	legend {
		padding: 0;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.moves {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
