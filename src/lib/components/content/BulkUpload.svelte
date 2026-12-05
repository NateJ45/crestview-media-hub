<script lang="ts">
	// Add many pictures and videos at once. Pick them (or drop them) and they go up one after
	// another through the same endpoint and rules as the single upload (`draft` lets the
	// description be blank for now). Each line says in words where it is, a failure never stops the
	// rest, and leaving the page mid-queue asks first. What lands is not public until a coordinator
	// fills in the description, release tick and who approved it ("Needs details" filter).
	import { invalidateAll } from '$app/navigation';
	import { Button, Field, Sheet } from '#lib/components/ui/index.js';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { pictureForm, VIDEO_BYTES } from '#lib/media-upload.js';
	import { videoOverWords } from '#lib/media-over.js';
	import {
		makeQueue,
		queueBusy,
		queueStatus,
		stateWords,
		type QueueItem
	} from '#lib/bulk-upload.js';

	let {
		onShowDetails,
		shoots = [],
		pickedShoot = ''
	}: {
		onShowDetails?: () => void;
		/** "From which shoot?": recent shoots (the shoot pipeline, docs/REFERENCE.md "Shoot board"). */
		shoots?: { id: string; label: string }[];
		/** The default: the shoot this person claimed most recently, else none. */
		pickedShoot?: string;
	} = $props();

	// Every file picked from now on goes up linked to this shoot ('' = not from a shoot).
	// svelte-ignore state_referenced_locally
	let shootId = $state(pickedShoot);
	const shootOptions = $derived([
		{ value: '', label: 'Not from a shoot' },
		...shoots.map((s) => ({ value: s.id, label: s.label }))
	]);

	let items = $state<QueueItem[]>([]);
	let files = new Map<number, File>();
	let running = false;
	let over = $state(false);
	let input = $state<HTMLInputElement>();
	let nextKey = 0;

	const busy = $derived(queueBusy(items));
	const status = $derived(queueStatus(items));
	const added = $derived(items.filter((i) => i.state === 'done').length);

	const guard = useUnsavedGuard(() => busy);

	function add(list: FileList | File[] | null) {
		const picked = Array.from(list ?? []);
		if (!picked.length) return;
		// A video over the limit says how far over ("Too big: 4.3 MB over the 20 MB limit").
		const lines = makeQueue(picked, nextKey).map((l, i) =>
			l.state === 'failed' && picked[i].type === 'video/mp4' && picked[i].size > VIDEO_BYTES
				? { ...l, message: videoOverWords(picked[i].size, VIDEO_BYTES, true) }
				: l
		);
		lines.forEach((l, i) => {
			if (l.state === 'waiting') files.set(l.key, picked[i]);
		});
		nextKey += picked.length;
		// The shoot is fixed per file when picked, so changing it later never moves a queued one.
		items = [...items, ...lines.map((l) => ({ ...l, shootId }))];
		if (input) input.value = '';
		void run();
	}

	function patch(key: number, change: Partial<QueueItem>) {
		items = items.map((i) => (i.key === key ? { ...i, ...change } : i));
	}

	async function send(item: QueueItem) {
		const f = files.get(item.key)!;
		const isVideo = f.type === 'video/mp4';
		try {
			const form = isVideo
				? (() => {
						const v = new FormData();
						v.append('video', f, f.name);
						return v;
					})()
				: await pictureForm(f);
			form.append('name', f.name);
			form.append('draft', 'on');
			if (item.shootId) form.append('shootId', item.shootId);
			const res = await fetch('/admin/media/upload', { method: 'POST', body: form });
			const out = (await res.json().catch(() => null)) as {
				ok: boolean;
				id?: string;
				message?: string;
			} | null;
			if (!out?.ok) throw new Error(out?.message ?? 'It did not save');
			patch(item.key, { state: 'done', id: out.id });
		} catch (err) {
			patch(item.key, {
				state: 'failed',
				message:
					err instanceof Error && err.message.length > 12
						? err.message
						: isVideo
							? 'That video could not be read. Try an MP4 saved as H.264.'
							: 'That picture could not be read. Try a JPEG or PNG.'
			});
		} finally {
			files.delete(item.key);
		}
	}

	/** One at a time: Workers limits make parallel uploads fail. Safe to call again while running. */
	async function run() {
		if (running) return;
		running = true;
		try {
			for (;;) {
				const next = items.find((i) => i.state === 'waiting');
				if (!next) break;
				patch(next.key, { state: 'uploading' });
				await send(next);
			}
		} finally {
			running = false;
			await invalidateAll();
		}
	}

	function drop(e: DragEvent) {
		e.preventDefault();
		over = false;
		add(e.dataTransfer?.files ?? null);
	}

	function clearFinished() {
		items = items.filter((i) => i.state === 'waiting' || i.state === 'uploading');
	}
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<section class="bulk" aria-labelledby="bulk-h">
	<h2 id="bulk-h" class="h">Add many at once</h2>
	{#if shoots.length}
		<div class="from">
			<Field
				label="From which shoot?"
				id="bulk-shoot"
				type="select"
				options={shootOptions}
				bind:value={shootId}
				hint="Links them to the shoot, so the shoot board can show how far its pictures have got."
			/>
		</div>
	{/if}
	<div
		class="zone"
		class:over
		role="group"
		aria-label="Drop pictures and videos here"
		ondragover={(e) => {
			e.preventDefault();
			over = true;
		}}
		ondragleave={() => (over = false)}
		ondrop={drop}
	>
		<label class="pick">
			<span class="lab">Pick pictures and videos</span>
			<input
				bind:this={input}
				type="file"
				multiple
				accept="image/jpeg,image/png,image/webp,video/mp4"
				onchange={(e) => add(e.currentTarget.files)}
			/>
		</label>
		<p class="adm-muted note">
			You can also drop them here. They go up one after another: pictures, or MP4 videos (H.264) up
			to 20 MB. You can fill in the descriptions afterwards. Nothing goes on a public page until a
			description, a photo release and who approved it are filled in.
		</p>
	</div>

	<p class="visually-hidden" role="status" aria-live="polite">{status}</p>

	{#if items.length}
		<p class="stat" aria-hidden="true">{status}</p>
		<ul class="lines">
			{#each items as i (i.key)}
				<li class="line" data-state={i.state}>
					<span class="nm">{i.name}</span>
					<span class="w">
						{#if i.state === 'done' && i.id}
							<a href={`/admin/media/${i.id}`}>Done: open it</a>
						{:else}
							{stateWords(i)}
						{/if}
					</span>
				</li>
			{/each}
		</ul>
		<div class="acts">
			{#if added && !busy}
				<Button variant="secondary" onclick={onShowDetails}>Show what needs details</Button>
			{/if}
			{#if !busy}
				<Button variant="secondary" onclick={clearFinished}>Clear the list</Button>
			{/if}
		</div>
	{/if}
</section>

<Sheet bind:open={guard.confirmLeave} title="Leave while pictures are still uploading?">
	<p>
		The rest of the list has not gone up yet. If you leave now, the ones still waiting are lost.
	</p>
	{#snippet footer()}
		<Button type="button" onclick={() => (guard.confirmLeave = false)}>Stay and finish</Button>
		<Button type="button" variant="danger" onclick={guard.leaveAnyway}>Leave anyway</Button>
	{/snippet}
</Sheet>

<style>
	.bulk {
		min-width: 0;
		box-sizing: border-box;
		display: grid;
		gap: var(--s-3);
		padding: var(--gutter);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.h {
		margin: 0;
		font-size: var(--t-lg);
	}
	.from {
		max-width: var(--measure-form);
	}
	.zone {
		min-width: 0;
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3);
		border: 2px dashed var(--ln);
		border-radius: var(--r-sm);
	}
	.zone.over {
		border-color: var(--acc);
		background: var(--sf2);
	}
	.pick {
		display: grid;
		gap: var(--s-1h);
	}
	.lab {
		font-weight: var(--w-bold);
	}
	.pick input {
		max-width: 100%;
		min-width: 0;
		min-height: var(--btn-h-lg);
		font-size: var(--t-base);
	}
	.note {
		margin: 0;
	}
	.stat {
		margin: 0;
		font-weight: var(--w-bold);
	}
	.lines {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.line {
		display: flex;
		justify-content: space-between;
		gap: var(--s-3);
		align-items: center;
		min-height: 44px;
		border-top: 1px solid var(--ln);
		font-size: var(--t-base);
	}
	.nm {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.w {
		flex: none;
		max-width: 55%;
		text-align: right;
		font-size: var(--t-sm);
	}
	.line[data-state='failed'] .w {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
