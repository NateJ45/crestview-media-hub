<script lang="ts">
	// Add many pictures and videos at once. Pick them (or drop them) and they go up one after
	// another through the same endpoint and rules as the single upload (`draft` lets the
	// description be blank for now). Each line says in words where it is, a failure never stops the
	// rest, and leaving the page mid-queue asks first. What lands is not public until a coordinator
	// fills in the description, release tick and who approved it ("Needs details" filter).
	import { invalidateAll } from '$app/navigation';
	import { Button, Field, IconButton, ProgressBar, Sheet } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import { expand } from '#lib/motion.js';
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
		onclose,
		shoots = [],
		pickedShoot = ''
	}: {
		onShowDetails?: () => void;
		/** Put the panel away (the page's button brings it back). Not offered mid-upload. */
		onclose?: () => void;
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
			// The file is kept, so "Try again" can send it once more.
			return;
		}
		files.delete(item.key);
	}

	/** Send a failed one again (only those whose file is still held: not a wrong type or size). */
	function retry(key: number) {
		if (!files.has(key)) return;
		patch(key, { state: 'waiting', message: '' });
		void run();
	}
	const size = (n: number) =>
		n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;
	const why = (i: QueueItem) => stateWords(i).replace(/\.$/, '');
	const finished = $derived(items.filter((i) => i.state === 'done' || i.state === 'failed').length);
	const failed = $derived(items.filter((i) => i.state === 'failed').length);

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
		for (const i of items) if (i.state === 'failed') files.delete(i.key);
		items = items.filter((i) => i.state === 'waiting' || i.state === 'uploading');
	}
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<section class="bulk" aria-labelledby="bulk-h" transition:expand>
	<header class="top">
		<div>
			<h2 id="bulk-h" class="h">Add pictures and videos</h2>
			<p class="sub">
				One or many. They wait under Needs details until each has a description and a release.
			</p>
		</div>
		{#if onclose && !busy}
			<IconButton icon="close" label="Close the upload panel" onclick={onclose} />
		{/if}
	</header>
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
		<span class="zi" aria-hidden="true"><Icon name="share-up" size={24} /></span>
		<p class="zt">Drop pictures and videos here</p>
		<Button variant="secondary" onclick={() => input?.click()}>Choose files</Button>
		<input
			bind:this={input}
			class="visually-hidden"
			type="file"
			multiple
			tabindex="-1"
			aria-label="Choose pictures and videos"
			accept="image/jpeg,image/png,image/webp,video/mp4"
			onchange={(e) => add(e.currentTarget.files)}
		/>
		<p class="zn">JPEG, PNG or WebP pictures. MP4 videos (H.264) up to 20 MB.</p>
	</div>
	{#if shoots.length}
		<div class="from">
			<Field
				label="From which shoot?"
				id="bulk-shoot"
				type="select"
				options={shootOptions}
				bind:value={shootId}
				hint="The shoot board then shows how far these pictures have got."
			/>
		</div>
	{/if}

	<p class="visually-hidden" role="status" aria-live="polite">{status}</p>

	{#if items.length}
		<div class="queue">
			<ProgressBar
				value={finished}
				max={items.length}
				label={status}
				unit="finished"
				status={failed ? `${failed} did not go in` : undefined}
				statusTone="warn"
			/>
			<ul class="lines">
				{#each items as i (i.key)}
					<li class="line" data-state={i.state}>
						<span class="mark" aria-hidden="true">
							{#if i.state === 'done'}<Icon name="check" size={18} />
							{:else if i.state === 'failed'}<Icon name="alert" size={18} />
							{:else if i.state === 'uploading'}<span class="spin"></span>
							{:else}<Icon name="clock" size={18} />{/if}
						</span>
						<span class="nm">
							<span class="fn">{i.name}</span>
							<span class="fs">
								{size(i.size)}{i.state === 'failed' ? `. ${why(i)}.` : ''}
							</span>
						</span>
						<span class="w">
							{#if i.state === 'done' && i.id}
								<a href={`/admin/media/${i.id}`}>Add its details</a>
							{:else if i.state === 'failed' && files.has(i.key)}
								<Button variant="quiet" size="sm" onclick={() => retry(i.key)}>Try again</Button>
							{:else if i.state === 'failed'}
								Not added
							{:else}
								{stateWords(i)}
							{/if}
						</span>
					</li>
				{/each}
			</ul>
			{#if !busy}
				<div class="acts">
					{#if added}
						<Button onclick={onShowDetails}>
							Fill in {added === 1 ? 'its' : 'their'} details
						</Button>
					{/if}
					<Button variant="secondary" onclick={clearFinished}>Clear the list</Button>
				</div>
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
		gap: var(--s-4);
		padding: var(--s-5);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
	}
	.top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--s-3);
	}
	.h {
		margin: 0;
		font-size: var(--t-lg);
	}
	.sub {
		margin: var(--s-1) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.from {
		max-width: var(--measure-form-min);
	}
	.zone {
		min-width: 0;
		display: grid;
		justify-items: center;
		gap: var(--s-2);
		padding: var(--s-6) var(--s-4);
		border: var(--ring-w-2) dashed var(--ln2);
		border-radius: var(--r-lg);
		background: var(--sf2);
		text-align: center;
		transition:
			border-color var(--dur-1) var(--ease-out),
			background var(--dur-1) var(--ease-out);
	}
	.zone.over {
		border-color: var(--acc);
		background: var(--accbg);
	}
	.zi {
		display: grid;
		place-items: center;
		inline-size: var(--tap);
		block-size: var(--tap);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--acc);
		box-shadow: var(--ring);
	}
	.zt {
		margin: 0;
		font-weight: var(--w-semi);
	}
	.zn {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* Touch has nothing to drop: the button is the way in. */
	@media (pointer: coarse) {
		.zt {
			display: none;
		}
	}
	.queue {
		display: grid;
		gap: var(--s-3);
	}
	.lines {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		max-height: 40vh;
		overflow-y: auto;
		border-radius: var(--r-sm);
		box-shadow: var(--ring);
	}
	.line {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: var(--s-3);
		align-items: center;
		min-height: var(--row-list);
		padding: var(--s-1) var(--s-3);
	}
	.line + .line {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.mark {
		display: grid;
		place-items: center;
		color: var(--ink2);
	}
	.line[data-state='done'] .mark {
		color: var(--ok);
	}
	.line[data-state='failed'] .mark {
		color: var(--warn);
	}
	.spin {
		inline-size: var(--s-4);
		block-size: var(--s-4);
		border: var(--ring-w-2) solid var(--ln2);
		border-top-color: var(--acc);
		border-radius: var(--r-pill);
		animation: bulk-spin 0.8s linear infinite; /* raw-ok: one turn of the busy mark */
	}
	@keyframes bulk-spin {
		to {
			transform: rotate(1turn);
		}
	}
	.nm {
		display: grid;
		min-width: 0;
	}
	.fn {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: var(--w-semi);
	}
	.fs {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.w {
		color: var(--ink2);
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	@media (prefers-reduced-motion: reduce) {
		.zone {
			transition: none;
		}
		.spin {
			animation: none;
		}
	}
</style>
