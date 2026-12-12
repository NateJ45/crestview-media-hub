<script lang="ts">
	// The message bar's + sheet (build A1, DESIGN.md "Message bar and picker"): a popover over the +
	// from 1024px, the one bottom sheet (with its drag handle) below. Recent pictures the person may
	// post come first: their own chat uploads and public-ready library pictures (never anyone else's
	// chat pictures). On a phone a Camera tile leads (`<input capture>`, asked only on that press).
	// Then one row of actions: Picture, Poll, Thread, Files and Event (build A2; `A2_FEATURES` can
	// still take Poll and Files out). A picked picture goes back to the bar through the same path as one from the
	// device, so its location is stripped on the server like any other.
	import { onMount, tick } from 'svelte';
	import { PICTURE_MIMES } from '#lib/chat.js';
	import { A2_FEATURES } from '#lib/chat-prefs.js';
	import { ACCEPT_FILES } from '#lib/chat-attach.js';
	import { recentPictures, type PlusPicture } from '#lib/chat-me.js';
	import Icon from '../Icon.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import { FORMATS, type FormatKey } from '#lib/chat-format.js';

	let {
		open = $bindable(false),
		anchor = null,
		onpicture,
		onthread,
		onfiles,
		onpoll,
		oncard,
		onformat
	}: {
		open?: boolean;
		/** The + button (wide screens): the popover sits above it. */
		anchor?: HTMLElement | null;
		/** A picture to attach, with alt words to start from (a library picture's own). */
		onpicture?: (file: Blob, alt?: string) => void;
		/** Start a thread from what is typed (rooms only). */
		onthread?: () => void;
		/** Files to attach (build A2): up to ten at once, checked again on upload. */
		onfiles?: (files: File[]) => void;
		/** Open the poll maker (build A2). */
		onpoll?: () => void;
		/** Open the event and shoot picker (build A2). */
		oncard?: () => void;
		/** Touch: the formatting row (the floating one over selected words is for a mouse). */
		onformat?: (f: FormatKey) => void;
	} = $props();

	let wide = $state(false);
	let touch = $state(false);
	let pop = $state<HTMLElement>();
	let device = $state<HTMLInputElement>();
	let camera = $state<HTMLInputElement>();
	let filesInput = $state<HTMLInputElement>();
	let pos = $state({ left: 8, bottom: 80 });
	let pics = $state<{ mine: PlusPicture[]; library: PlusPicture[] } | null>(null);
	let busy = $state<string | null>(null);
	let problem = $state('');
	let opener: Element | null = null;

	onMount(() => {
		const mql = matchMedia('(min-width: 1024px)');
		wide = mql.matches;
		touch = matchMedia('(pointer: coarse)').matches;
		const on = () => (wide = mql.matches);
		mql.addEventListener('change', on);
		return () => mql.removeEventListener('change', on);
	});

	$effect(() => {
		if (!open) return;
		opener = document.activeElement;
		problem = '';
		if (!pics && onpicture) void recentPictures().then((p) => (pics = p));
	});
	$effect(() => {
		if (!open || !wide || !pop || !anchor) return;
		const r = anchor.getBoundingClientRect();
		pos = { left: Math.max(8, r.left), bottom: window.innerHeight - r.top + 8 };
		if (!pop.matches(':popover-open')) pop.showPopover();
		void tick().then(() => pop?.querySelector<HTMLElement>('button')?.focus());
	});

	function close() {
		open = false;
		if (opener instanceof HTMLElement) opener.focus();
	}

	async function pickRecent(p: PlusPicture) {
		busy = p.id;
		problem = '';
		try {
			const res = await fetch(p.url);
			if (!res.ok) throw new Error('gone');
			onpicture?.(await res.blob(), p.alt);
			close();
		} catch {
			problem = 'That picture could not be loaded. Try another one.';
		} finally {
			busy = null;
		}
	}

	function fromInput(input: HTMLInputElement | undefined) {
		const f = input?.files?.[0];
		if (input) input.value = '';
		if (!f) return;
		onpicture?.(f);
		close();
	}

	function fromFiles() {
		const list = [...(filesInput?.files ?? [])];
		if (filesInput) filesInput.value = '';
		if (!list.length) return;
		onfiles?.(list);
		close();
	}
	function then(fn?: () => void) {
		close();
		fn?.();
	}

	const all = $derived(pics ? [...pics.mine, ...pics.library] : []);
</script>

{#snippet body()}
	<div class="plus">
		{#if onpicture}
			<div class="strip" role="group" aria-label="Recent pictures">
				{#if touch}
					<button type="button" class="tile cam" onclick={() => camera?.click()}>
						<Icon name="camera" size={26} />
						<span>Camera</span>
					</button>
				{/if}
				{#each all as p (p.id)}
					<button
						type="button"
						class="tile"
						aria-label="Add this picture: {p.alt || 'a picture'}"
						aria-busy={busy === p.id}
						disabled={!!busy}
						onclick={() => void pickRecent(p)}
					>
						<img src={p.url} alt="" loading="lazy" decoding="async" />
						{#if pics?.library.some((l) => l.id === p.id)}
							<span class="tag">Library</span>
						{/if}
					</button>
				{/each}
				{#if pics && !all.length && !touch}
					<p class="none">
						Pictures you post here, and library pictures ready to share, show up here.
					</p>
				{/if}
			</div>
		{/if}
		{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
		<div class="acts">
			{#if onpicture}
				<button type="button" class="act" onclick={() => device?.click()}>
					<span class="ic"><Icon name="image" size={22} /></span>
					<span>Picture</span>
				</button>
			{/if}
			{#if A2_FEATURES.poll && onpoll}
				<button type="button" class="act" onclick={() => then(onpoll)}>
					<span class="ic"><Icon name="poll" size={22} /></span>
					<span>Poll</span>
				</button>
			{/if}
			{#if onthread}
				<button
					type="button"
					class="act"
					onclick={() => {
						close();
						onthread?.();
					}}
				>
					<span class="ic"><Icon name="thread" size={22} /></span>
					<span>Thread</span>
				</button>
			{/if}
			{#if A2_FEATURES.files && onfiles}
				<button type="button" class="act" onclick={() => filesInput?.click()}>
					<span class="ic"><Icon name="paperclip" size={22} /></span>
					<span>Files</span>
				</button>
			{/if}
			{#if oncard}
				<button type="button" class="act" onclick={() => then(oncard)}>
					<span class="ic"><Icon name="calendar" size={22} /></span>
					<span>Event</span>
				</button>
			{/if}
		</div>
		{#if touch && onformat}
			<div class="fmt" role="group" aria-label="Format">
				<span class="fmt-h">Format</span>
				{#each FORMATS as f (f.key)}
					<button
						type="button"
						class="fb"
						aria-label={f.label}
						onclick={() => {
							close();
							onformat?.(f.key);
						}}
					>
						{#if f.icon}<Icon name={f.icon} size={18} />{:else}<span
								class="fg {f.key}"
								aria-hidden="true"
							>
								{f.glyph}
							</span>{/if}
					</button>
				{/each}
			</div>
		{/if}
		<input
			bind:this={device}
			class="visually-hidden"
			type="file"
			accept={PICTURE_MIMES.join(',')}
			tabindex="-1"
			aria-hidden="true"
			onchange={() => fromInput(device)}
		/>
		<input
			bind:this={filesInput}
			class="visually-hidden"
			type="file"
			multiple
			accept={ACCEPT_FILES}
			tabindex="-1"
			aria-hidden="true"
			onchange={fromFiles}
		/>
		<input
			bind:this={camera}
			class="visually-hidden"
			type="file"
			accept="image/*"
			capture="environment"
			tabindex="-1"
			aria-hidden="true"
			onchange={() => fromInput(camera)}
		/>
	</div>
{/snippet}

{#if open}
	{#if wide}
		<div
			bind:this={pop}
			class="pop"
			popover="auto"
			style:left="{pos.left}px"
			style:bottom="{pos.bottom}px"
			ontoggle={(e) => e.newState === 'closed' && open && close()}
		>
			{@render body()}
		</div>
	{:else}
		<Sheet bind:open title="Add to your message" closeLabel="Close">
			{@render body()}
		</Sheet>
	{/if}
{/if}

<style>
	.pop {
		position: fixed;
		inset: auto;
		margin: 0;
		padding: var(--s-3);
		width: min(calc(var(--s-16) * 6), calc(100vw - var(--s-4)));
		border: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--ring), var(--e-3);
		z-index: var(--z-popover);
	}
	.plus {
		display: grid;
		gap: var(--s-3);
	}
	/* Recent pictures: a grid of square tiles, three across (four on a wide popover). */
	.strip {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--s-1h);
		max-height: calc(var(--s-16) * 4);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.pop .strip {
		grid-template-columns: repeat(4, minmax(0, 1fr));
		max-height: calc(var(--s-16) * 3);
	}
	.tile {
		position: relative;
		aspect-ratio: 1;
		padding: 0;
		overflow: hidden;
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
		cursor: pointer;
		transition: transform var(--dur-1) var(--ease-out);
	}
	.tile img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.tile:active {
		transform: scale(0.97); /* raw-ok: a press nudge, as every kit button */
	}
	.tile[aria-busy='true'] {
		opacity: 0.6;
	}
	.cam {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: var(--s-1);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.tag {
		position: absolute;
		inset-inline-start: var(--s-1);
		inset-block-end: var(--s-1);
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: color-mix(in srgb, var(--black) 62%, transparent);
		color: var(--white);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.none {
		grid-column: 1 / -1;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.problem {
		margin: 0;
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	/* The action row: one soft tray, icon over word, every action the same width. */
	.fmt {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1);
		margin-top: var(--s-3);
	}
	.fmt-h {
		flex-basis: 100%;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.fb {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink);
		font: inherit;
		cursor: pointer;
	}
	.fg.bold {
		font-weight: var(--w-bold);
	}
	.fg.italic {
		font-style: italic;
	}
	.fg.strike {
		text-decoration: line-through;
	}
	.fg.code {
		font-family: var(--mono);
		font-size: var(--t-sm);
	}
	.fb:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
	}
	.acts {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		gap: var(--s-1);
		padding: var(--s-1);
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	.act {
		display: grid;
		justify-items: center;
		gap: var(--s-1);
		min-height: var(--s-16);
		padding: var(--s-2) var(--s-1);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		cursor: pointer;
		transition: background var(--dur-1) var(--ease-out);
	}
	.act:hover:not(:disabled) {
		background: var(--card);
	}
	.act:disabled {
		color: var(--ink2);
		cursor: default;
	}
	.ic {
		display: grid;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		border-radius: var(--r-pill);
		background: var(--card);
		box-shadow: var(--ring);
	}
	.tile:focus-visible,
	.act:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the tile */
	}
	@media (prefers-reduced-motion: reduce) {
		.tile,
		.act {
			transition: none;
		}
	}
</style>
