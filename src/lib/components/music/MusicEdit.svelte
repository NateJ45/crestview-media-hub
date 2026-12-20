<script lang="ts">
	// A leader's side of the music on one song, or on the whole service when no item is given
	// (docs/FEATURE-RULES.md "Music files"): what is there, files this song had before, and "Add
	// files or links". Several files at once, each with what it is, its part and its key, one after
	// another with its progress. Adding, changing or taking off tells nobody.
	import { onDestroy, untrack } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { Button, Field, IconButton, ProgressBar, Sheet } from '#lib/components/ui/index.js';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { expand } from '#lib/motion.js';
	import {
		guessLabel,
		guessPart,
		LICENSE_LINE,
		MUSIC_ACCEPT,
		MUSIC_LABELS,
		MUSIC_MAX_BYTES,
		MUSIC_MAX_WORDS,
		MUSIC_TAKES,
		musicWords,
		PART_IDEAS,
		shortDateOf,
		sizeWords,
		TOO_BIG,
		type MusicLabel,
		type MusicOffer,
		type MusicView
	} from '#lib/music.js';
	import { toast } from '#lib/toast.svelte.js';
	import { postOrder } from '../service/order/order-post.js';
	import MusicList from './MusicList.svelte';
	import { uploadMusic } from './music-upload.js';

	let {
		date,
		serviceId,
		service,
		item = null,
		name,
		files,
		flush
	}: {
		date: string;
		serviceId: string;
		service: string;
		/** The song in the order; null for the whole service. */
		item?: { id: string; title: string; songKey: string } | null;
		/** What the player calls a recording. */
		name: string;
		files: MusicView[];
		/** Saves the order first, so the song is in it; false when it could not. */
		flush?: () => Promise<boolean>;
	} = $props();

	const uid = $props.id();
	const where = $derived({ date, serviceId, service, itemId: item?.id ?? '' });
	const labels = Object.entries(MUSIC_LABELS).map(([value, label]) => ({ value, label }));

	let gone = false;
	onDestroy(() => (gone = true));

	async function act(kind: string, fields: Record<string, string | number> = {}) {
		const r = await postOrder(kind, { ...where, ...fields });
		const data = r.type === 'success' || r.type === 'failure' ? r.data : null;
		return {
			ok: r.type === 'success',
			message: String(data?.message ?? 'That did not work. Try again.'),
			data
		};
	}
	async function settle(): Promise<boolean> {
		if (!flush || (await flush())) return true;
		toast.show({ message: 'Finish this item first: it has not saved.', tone: 'error' });
		return false;
	}

	// ---------- files this song had before ----------

	let offers = $state<MusicOffer[]>([]);
	let asked = 0;
	async function askOffers() {
		const n = ++asked;
		const r = await act('musicOffers');
		if (n === asked && !gone) offers = (r.ok && (r.data?.offers as MusicOffer[])) || [];
	}
	const title = $derived(item?.title.trim() ?? '');
	const have = $derived(files.map((f) => f.id).join());
	$effect(() => {
		void have;
		if (!title) {
			offers = [];
			return;
		}
		// After the name has settled and saved: the hub looks the song up by what it holds.
		const t = setTimeout(() => untrack(() => void askOffers()), 1200);
		return () => clearTimeout(t);
	});
	async function use(ids: string[]) {
		const r = await act('musicUse', { ids: JSON.stringify(ids) });
		toast.show({ message: r.message, tone: r.ok ? 'ok' : 'error' });
		await invalidateAll();
		await askOffers();
	}
	async function forget(o: MusicOffer) {
		const r = await act('musicRetire', { id: o.id });
		toast.show({ message: r.message, tone: r.ok ? 'ok' : 'error' });
		await askOffers();
	}

	// ---------- adding ----------

	interface Waiting {
		key: number;
		file: File;
		label: MusicLabel;
		part: string;
		songKey: string;
		state: 'ready' | 'sending' | 'failed';
		share: number;
		problem: string;
	}
	let queue = $state<Waiting[]>([]);
	let nextKey = 0;
	let adding = $state(false);
	let working = $state(false);
	let over = $state(false);
	let input = $state<HTMLInputElement>();
	const guard = useUnsavedGuard(() => working);

	function pick(list: FileList | null | undefined) {
		for (const file of list ?? []) {
			const label = guessLabel(file.name, file.type);
			queue.push({
				key: nextKey++,
				file,
				label,
				part: guessPart(file.name),
				songKey: label === 'lyrics' ? '' : (item?.songKey ?? ''),
				state: 'ready',
				share: 0,
				problem: file.size > MUSIC_MAX_BYTES ? TOO_BIG : ''
			});
		}
		if (input) input.value = '';
		adding = true;
	}
	const sendable = $derived(queue.filter((q) => q.file.size <= MUSIC_MAX_BYTES));

	async function send() {
		if (working || !(await settle())) return;
		working = true;
		const to = { ...where };
		let added = 0;
		for (const q of [...sendable]) {
			q.state = 'sending';
			q.problem = '';
			const r = await uploadMusic(
				q.file,
				{ ...to, label: q.label, part: q.part, songKey: q.songKey, name: q.file.name },
				(share) => (q.share = share)
			);
			if (r.ok) {
				added++;
				queue = queue.filter((x) => x.key !== q.key);
			} else {
				q.state = 'failed';
				q.problem = r.message;
				q.share = 0;
			}
		}
		working = false;
		if (added) {
			toast.show({ message: added === 1 ? 'Added.' : `${added} files added.`, tone: 'ok' });
			await invalidateAll();
		}
		if (!queue.length) adding = false;
	}

	let link = $state({ url: '', label: 'recording', part: '', songKey: '' });
	let linkBusy = $state(false);
	let linkProblem = $state('');
	async function addLink() {
		linkProblem = '';
		if (!(await settle())) return;
		linkBusy = true;
		const r = await act('musicLink', link);
		linkBusy = false;
		if (!r.ok) {
			linkProblem = r.message;
			return;
		}
		link = { url: '', label: 'recording', part: '', songKey: '' };
		toast.show({ message: r.message, tone: 'ok' });
		await invalidateAll();
	}

	// ---------- what is there ----------

	let editing = $state<{ id: string; label: string; part: string; songKey: string } | null>(null);
	let editProblem = $state('');
	let editBusy = $state(false);
	async function saveEdit() {
		if (!editing) return;
		editBusy = true;
		const r = await act('musicChange', editing);
		editBusy = false;
		editProblem = r.ok ? '' : r.message;
		if (!r.ok) return;
		editing = null;
		await invalidateAll();
	}
	async function takeOff(m: MusicView) {
		const r = await act('musicOff', { useId: m.useId });
		toast.show({
			message: r.message,
			tone: r.ok ? 'ok' : 'error',
			...(r.ok
				? {
						undo: async () => {
							await act('musicBack', { useId: m.useId });
							await invalidateAll();
						}
					}
				: {})
		});
		await invalidateAll();
	}
	async function keep(m: MusicView) {
		const r = await act('musicKeep', { id: m.id });
		toast.show({ message: r.message, tone: r.ok ? 'ok' : 'error' });
		await invalidateAll();
	}
	const more = (m: MusicView) => [
		{
			label: 'Change what it is',
			onselect: () => {
				editProblem = '';
				editing = { id: m.id, label: m.label, part: m.part, songKey: m.songKey };
			}
		},
		...(m.forSong ? [{ label: 'It is for this song too', onselect: () => void keep(m) }] : []),
		{ label: 'Take it off', danger: true, onselect: () => void takeOff(m) }
	];
</script>

<svelte:window onbeforeunload={guard.onUnload} />
<Sheet bind:open={guard.confirmLeave} title="Leave while files are still going up?">
	<p>What has finished is kept. The rest would need adding again.</p>
	{#snippet footer()}
		<Button variant="danger" onclick={guard.leaveAnyway}>Leave anyway</Button>
		<Button onclick={() => (guard.confirmLeave = false)}>Stay and finish</Button>
	{/snippet}
</Sheet>

{#snippet details(
	d: { label: string; part: string; songKey: string },
	id: string,
	disabled: boolean
)}
	<Field
		label="What it is"
		id="{id}-label"
		type="select"
		options={labels}
		bind:value={d.label}
		{disabled}
	/>
	<div class="pair">
		<Field
			label="Part"
			id="{id}-part"
			list="{uid}-parts"
			autocomplete="off"
			optional
			bind:value={d.part}
			{disabled}
		/>
		<Field
			label="Key"
			id="{id}-key"
			placeholder="G"
			autocomplete="off"
			optional
			bind:value={d.songKey}
			{disabled}
		/>
	</div>
{/snippet}

<div
	class="music"
	class:over
	role="group"
	aria-label={item ? 'Music for this song' : 'Music for the whole service'}
	ondragover={(e) => {
		if (!e.dataTransfer?.types.includes('Files')) return;
		e.preventDefault();
		over = true;
	}}
	ondragleave={() => (over = false)}
	ondrop={(e) => {
		if (!e.dataTransfer?.files.length) return;
		e.preventDefault();
		over = false;
		pick(e.dataTransfer.files);
	}}
>
	<datalist id="{uid}-parts">
		{#each PART_IDEAS as p (p)}<option value={p}></option>{/each}
	</datalist>

	{#if files.length}
		<MusicList {files} song={name} label="Music added" {more} />
	{/if}

	{#if editing}
		<div class="form" transition:expand>
			{@render details(editing, `${uid}-edit`, false)}
			{#if editProblem}<p class="bad" role="alert">{editProblem}</p>{/if}
			<div class="buttons">
				<Button size="sm" busy={editBusy} busyLabel="Saving" onclick={saveEdit}>Save</Button>
				<Button size="sm" variant="quiet" onclick={() => (editing = null)}>Cancel</Button>
			</div>
		</div>
	{/if}

	{#if offers.length}
		<section class="before" aria-labelledby="{uid}-before" transition:expand>
			<div class="head">
				<h4 id="{uid}-before">Used before with this song</h4>
				{#if offers.length > 1}
					<Button size="sm" variant="secondary" onclick={() => use(offers.map((o) => o.id))}>
						Use all {offers.length}
					</Button>
				{/if}
			</div>
			<ul>
				{#each offers as o (o.id)}
					<li>
						<span>
							{musicWords(o)}
							{#if o.name || o.last}
								<small>
									{[o.name, o.last ? `last on ${shortDateOf(o.last)}` : '']
										.filter(Boolean)
										.join(', ')}
								</small>
							{/if}
						</span>
						<Button size="sm" variant="quiet" onclick={() => use([o.id])}>
							Use<span class="visually-hidden"> {musicWords(o)}</span>
						</Button>
						<IconButton
							icon="close"
							label="Do not offer {musicWords(o)} again"
							onclick={() => forget(o)}
						/>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if !adding}
		<div class="buttons">
			<Button size="sm" variant="secondary" icon="plus" onclick={() => (adding = true)}>
				Add files or links
			</Button>
		</div>
	{:else}
		<div class="form" transition:expand>
			<p class="license">{LICENSE_LINE}</p>
			<input
				bind:this={input}
				class="visually-hidden"
				tabindex="-1"
				aria-hidden="true"
				type="file"
				multiple
				accept={MUSIC_ACCEPT}
				onchange={(e) => pick(e.currentTarget.files)}
			/>
			<div class="buttons">
				<Button
					size="sm"
					variant="secondary"
					icon="doc"
					disabled={working}
					onclick={() => input?.click()}
				>
					{queue.length ? 'Choose more files' : 'Choose files'}
				</Button>
				{#if !queue.length}
					<Button size="sm" variant="quiet" onclick={() => (adding = false)}>Cancel</Button>
				{/if}
			</div>
			<p class="quiet">
				{MUSIC_TAKES}, up to {MUSIC_MAX_WORDS} each. You can pick several, or drop them here.
			</p>

			{#each queue as q (q.key)}
				<div class="file" transition:expand>
					<div class="head">
						<p class="name">{q.file.name}<small>{sizeWords(q.file.size)}</small></p>
						{#if q.state !== 'sending'}
							<IconButton
								icon="close"
								label="Leave out {q.file.name}"
								disabled={working}
								onclick={() => (queue = queue.filter((x) => x.key !== q.key))}
							/>
						{/if}
					</div>
					{#if q.file.size <= MUSIC_MAX_BYTES}
						{@render details(q, `${uid}-${q.key}`, working)}
					{/if}
					{#if q.state === 'sending'}
						<ProgressBar
							value={Math.round(q.share * 100)}
							max={100}
							count="{Math.round(q.share * 100)}%"
							label={q.share < 1 ? 'Adding' : 'Nearly there'}
						/>
					{/if}
					{#if q.problem}<p class="bad" role="alert">{q.problem}</p>{/if}
				</div>
			{/each}
			{#if queue.length}
				<div class="buttons">
					{#if sendable.length}
						<Button size="sm" busy={working} busyLabel="Adding" onclick={send}>
							{sendable.length === 1 ? 'Add this file' : `Add ${sendable.length} files`}
						</Button>
					{/if}
					<Button
						size="sm"
						variant="quiet"
						disabled={working}
						onclick={() => {
							queue = [];
							adding = false;
						}}
					>
						Cancel
					</Button>
				</div>
			{:else}
				<form
					class="file"
					onsubmit={(e) => {
						e.preventDefault();
						void addLink();
					}}
				>
					<Field
						label="Or paste a link"
						id="{uid}-url"
						type="url"
						inputmode="url"
						placeholder="https://"
						autocomplete="off"
						error={linkProblem}
						bind:value={link.url}
					/>
					{#if link.url.trim()}
						<div class="form" transition:expand>
							{@render details(link, `${uid}-link`, linkBusy)}
							<div class="buttons">
								<Button size="sm" type="submit" busy={linkBusy} busyLabel="Adding">
									Add the link
								</Button>
							</div>
						</div>
					{/if}
				</form>
			{/if}
		</div>
	{/if}
</div>

<style>
	.music,
	.form,
	.file,
	.before {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.music {
		border-radius: var(--r-sm);
	}
	.music.over {
		outline: var(--ring-w-2) dashed var(--acc);
		outline-offset: var(--s-2);
	}
	.before {
		gap: var(--s-1);
	}
	.pair {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: var(--s-3);
		align-items: start;
	}
	.file {
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-width: 0;
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	h4,
	p,
	ul {
		margin: 0;
	}
	h4 {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	ul {
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--row-list);
		border-bottom: 1px solid var(--ln);
	}
	li > span {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.name {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	small {
		display: block;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.quiet,
	.license,
	.bad {
		font-size: var(--t-sm);
	}
	.quiet {
		color: var(--ink2);
	}
	.bad {
		color: var(--badink);
	}
</style>
