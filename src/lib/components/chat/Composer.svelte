<script lang="ts">
	// The message field of a room or a thread: the step-1 well (grows to 10rem), an emoji button, a
	// GIF button, Send. Enter sends with a mouse and keyboard, Shift+Enter is a new line; on a touch
	// screen Enter is always a new line. Typing @ and letters suggests first names already seen in
	// the room (never a fetched list). A refusal the person can fix puts their words back with the
	// reason under the field, calmly (never red); a dropped connection keeps the line as "Not sent".
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import { MAX_BODY, PICTURE_MIMES, PICTURE_WORDS, gifToken } from '#lib/chat.js';
	import { giphyToken } from '#lib/giphy.js';
	import { preparePicture } from '#lib/chat-picture.js';
	import { coarsePointer, toneOf } from '#lib/chat-ui.js';
	import type { SendResult } from '#lib/chat-client.svelte.js';
	import IconButton from '../ui/IconButton.svelte';
	import Icon from '../Icon.svelte';
	import { expand, rise } from '#lib/motion.js';
	import EmojiPicker from './EmojiPicker.svelte';
	import GifShelf from './GifShelf.svelte';

	let {
		onsend,
		onemoji,
		placeholder = 'Write a message',
		hint = '',
		names = [],
		onpicture,
		voice
	}: {
		onsend: (body: string) => Promise<SendResult>;
		/**
		 * Step 5: send one picture with the field's words as its caption. Without it there is no
		 * picture button (a room closed to pictures for this person, or a thread panel).
		 */
		onpicture?: (picture: { blob: Blob; name: string }, caption: string) => Promise<SendResult>;
		/** An emoji was picked (so it counts toward Recent). */
		onemoji?: (emoji: string) => void;
		placeholder?: string;
		/** One quiet line under the field when there is no problem to show. */
		hint?: string;
		/** First names to suggest after @ (the authors and reactors already loaded). */
		names?: string[];
		/** A slot before Send for voice (push to talk), filled by the voice rooms work. */
		voice?: Snippet;
	} = $props();

	const uid = $props.id();
	let text = $state('');
	let problem = $state('');
	let field = $state<HTMLTextAreaElement>();
	let tools = $state<HTMLElement>();
	let emojiOpen = $state(false);
	let gifOpen = $state(false);
	let caret = $state(0);
	let active = $state(0);
	let dismissed = $state(false);

	const left = $derived(MAX_BODY - [...text].length);

	// ---------- a picture (step 5) ----------
	let picker = $state<HTMLInputElement>();
	let picture = $state<{ blob: Blob; name: string; preview: string } | null>(null);
	let preparing = $state(false);

	function clearPicture() {
		if (picture) URL.revokeObjectURL(picture.preview);
		picture = null;
		if (picker) picker.value = '';
	}

	async function takePicture(file: File | Blob | null | undefined) {
		if (!file || !onpicture) return;
		problem = '';
		preparing = true;
		const r = await preparePicture(file);
		preparing = false;
		if (!r.ok) {
			problem = PICTURE_WORDS[r.problem];
			if (picker) picker.value = '';
			return;
		}
		clearPicture();
		picture = { blob: r.blob, name: r.name, preview: URL.createObjectURL(r.blob) };
		queueMicrotask(() => field?.focus());
	}

	// A picture pasted into the field is attached the same way (the button stays the main way).
	function paste(e: ClipboardEvent) {
		if (!onpicture) return;
		const item = [...(e.clipboardData?.items ?? [])].find(
			(i) => i.kind === 'file' && i.type.startsWith('image/')
		);
		if (!item) return;
		e.preventDefault();
		void takePicture(item.getAsFile());
	}
	onDestroy(clearPicture);

	const query = $derived.by(() => {
		const m = /(^|[\s(])@([A-Za-z'-]{0,30})$/.exec(text.slice(0, caret));
		return m ? m[2] : null;
	});
	const options = $derived(
		query === null || dismissed
			? []
			: names.filter((n) => n.toLowerCase().startsWith(query.toLowerCase())).slice(0, 6)
	);
	const listOpen = $derived(options.length > 0);

	$effect(() => {
		// A new query starts at the top of the list and shows it again after Esc.
		void query;
		untrack(() => {
			active = 0;
			dismissed = false;
		});
	});

	export function fill(words: string) {
		text = words;
		queueMicrotask(() => {
			resize();
			field?.focus();
		});
	}
	/** Adds words at the end of what is already typed ("@Sam " from a profile card). */
	export function append(words: string) {
		fill(text && !/\s$/.test(text) ? `${text} ${words}` : `${text}${words}`);
	}
	export function focus() {
		field?.focus();
	}

	function resize() {
		if (!field) return;
		field.style.height = 'auto';
		field.style.height = `${Math.min(field.scrollHeight, 160)}px`; // raw-ok: 10rem cap, as the field's max-height
	}

	function sync() {
		caret = field?.selectionStart ?? text.length;
	}

	async function submit(raw: string, restore: boolean) {
		const body = raw.trim();
		if (picture && restore && onpicture) {
			// The picture leaves the field at once; it shows as "Sending" in the list.
			const pic = { blob: picture.blob, name: picture.name };
			URL.revokeObjectURL(picture.preview);
			picture = null;
			if (picker) picker.value = '';
			problem = '';
			text = '';
			resize();
			const r = await onpicture(pic, body);
			if (!r.ok) {
				problem = r.message;
				if (!r.keep && !text) {
					text = body;
					queueMicrotask(resize);
				}
			}
			return;
		}
		if (!body) return;
		problem = '';
		if (restore) {
			text = '';
			resize();
		}
		const r = await onsend(body);
		if (r.ok) return;
		problem = r.message;
		// A refusal the person can fix goes back into the field if it is still empty.
		if (restore && !r.keep && !text) {
			text = body;
			queueMicrotask(resize);
		}
	}

	function send(e: SubmitEvent) {
		e.preventDefault();
		void submit(text, true);
		field?.focus();
	}

	function pickName(name: string) {
		const start = caret - (query?.length ?? 0) - 1;
		text = `${text.slice(0, start)}@${name} ${text.slice(caret)}`;
		const at = start + name.length + 2;
		queueMicrotask(() => {
			field?.focus();
			field?.setSelectionRange(at, at);
			caret = at;
			resize();
		});
	}

	function keydown(e: KeyboardEvent) {
		if (listOpen) {
			if (e.key === 'ArrowDown') {
				e.preventDefault();
				active = (active + 1) % options.length;
				return;
			}
			if (e.key === 'ArrowUp') {
				e.preventDefault();
				active = (active - 1 + options.length) % options.length;
				return;
			}
			if (e.key === 'Enter' || e.key === 'Tab') {
				e.preventDefault();
				pickName(options[active]);
				return;
			}
			if (e.key === 'Escape') {
				e.preventDefault();
				e.stopPropagation();
				dismissed = true;
				return;
			}
		}
		if (e.key !== 'Enter' || e.isComposing) return;
		const modified = e.metaKey || e.ctrlKey;
		if (modified || (!e.shiftKey && !coarsePointer())) {
			e.preventDefault();
			void submit(text, true);
		}
	}

	function insert(emoji: string) {
		const s = field?.selectionStart ?? text.length;
		const t = field?.selectionEnd ?? text.length;
		const add = emoji.startsWith(':') ? `${emoji} ` : emoji;
		text = text.slice(0, s) + add + text.slice(t);
		const at = s + add.length;
		onemoji?.(emoji);
		queueMicrotask(() => {
			field?.focus();
			field?.setSelectionRange(at, at);
			caret = at;
			resize();
		});
	}

	function sendGif(id: string) {
		void submit(gifToken(id), false);
	}
	function sendGiphy(ref: string) {
		void submit(giphyToken(ref), false);
	}
</script>

<form class="composer" onsubmit={send} data-tour="chat-composer">
	<label class="visually-hidden" for="{uid}-f">Message</label>
	<div class="well" class:filled={!!text.trim() || !!picture} class:held={!!picture}>
		{#if picture || preparing}
			<div class="attach" transition:expand>
				{#if picture}
					<figure class="thumb" in:rise>
						<img src={picture.preview} alt="Ready to send" />
						<button
							type="button"
							class="drop"
							aria-label="Remove the picture"
							onclick={() => {
								clearPicture();
								field?.focus();
							}}
						>
							<Icon name="close" size={12} stroke={2.6} />
						</button>
					</figure>
					<p class="attach-words">
						<strong>Picture ready</strong>
						<span>Add words as a caption, or just send it.</span>
					</p>
				{:else}
					<p class="attach-words"><span>Getting the picture ready…</span></p>
				{/if}
			</div>
		{/if}
		{#if onpicture}
			<div class="plus">
				<IconButton
					icon="plus"
					label="Add a picture"
					onclick={() => picker?.click()}
					data-tour="chat-picture"
				/>
				<input
					bind:this={picker}
					class="visually-hidden"
					type="file"
					accept={PICTURE_MIMES.join(',')}
					tabindex="-1"
					aria-hidden="true"
					onchange={(e) => void takePicture(e.currentTarget.files?.[0])}
				/>
			</div>
		{/if}
		<div class="entry">
			{#if listOpen}
				<div class="suggest" in:rise={{ y: 4 }}>
					<p class="suggest-h" aria-hidden="true">People in this room</p>
					<ul id="{uid}-s" role="listbox" aria-label="People to mention">
						{#each options as n, i (n)}
							<li
								id="{uid}-o{i}"
								role="option"
								aria-selected={i === active}
								class:on={i === active}
								onpointerdown={(e) => {
									e.preventDefault();
									pickName(n);
								}}
							>
								<span class="ini" data-hue={toneOf(n)} aria-hidden="true">{n.slice(0, 1)}</span>
								<span class="nm">{n}</span>
								{#if i === active}<kbd class="kbd-only" aria-hidden="true">Enter</kbd>{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/if}
			<textarea
				id="{uid}-f"
				bind:this={field}
				bind:value={text}
				rows="1"
				maxlength={MAX_BODY}
				{placeholder}
				role="combobox"
				aria-autocomplete="list"
				aria-expanded={listOpen}
				aria-controls={listOpen ? `${uid}-s` : undefined}
				aria-activedescendant={listOpen ? `${uid}-o${active}` : undefined}
				oninput={() => {
					resize();
					sync();
				}}
				onkeyup={sync}
				onclick={sync}
				onpaste={paste}
				onkeydown={keydown}></textarea>
		</div>
		<div class="tools" bind:this={tools}>
			<button type="button" class="gif" aria-label="Add a GIF" onclick={() => (gifOpen = true)}>
				GIF
			</button>
			<IconButton icon="smile" label="Add an emoji" onclick={() => (emojiOpen = true)} />
		</div>
		<div class="go">
			<span class="count" class:low={left < 100} aria-live="polite">
				{left < 200 ? `${left} left` : ''}
			</span>
			{@render voice?.()}
			<button type="submit" class="send" disabled={!text.trim() && !picture} aria-label="Send">
				<Icon name="arrow-up" size={20} stroke={2.4} />
			</button>
		</div>
	</div>
	{#if problem || hint}
		<div class="under">
			{#if problem}
				<p class="problem" role="alert">{problem}</p>
			{:else}
				<p class="hint">{hint}</p>
			{/if}
		</div>
	{/if}
</form>

<EmojiPicker bind:open={emojiOpen} anchor={tools} onpick={insert} />
<GifShelf bind:open={gifOpen} onpick={sendGif} onpickgiphy={sendGiphy} />

<style>
	/* The composer measures its own width: wide, the words sit over a tool row (Send at its end);
	   narrow (a phone, a slim panel), tools, words and Send share one row. */
	.composer {
		container-type: inline-size;
		display: grid;
		gap: var(--s-1);
		width: 100%;
	}
	/* One wide rounded field: + (a picture) at the start, the words, then GIF, emoji and Send. */
	.well {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto auto;
		grid-template-areas:
			'attach attach attach attach'
			'plus entry tools go';
		align-items: end;
		gap: var(--s-h);
		padding: var(--s-1);
		background: var(--sf2);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		transition:
			box-shadow var(--dur-1) var(--ease-out),
			background var(--dur-1) var(--ease-out);
	}
	/* A phone: one large rounded pill (+ at the start, GIF, emoji and Send at the end); it squares
	   off a little while a picture waits above the field. */
	@media (max-width: 1023.98px) {
		.well {
			padding: var(--s-1) var(--s-1h);
			border-radius: var(--r-pill);
		}
		.well.held {
			border-radius: var(--r-lg);
		}
	}
	.well:focus-within {
		background: var(--card);
		box-shadow:
			inset 0 0 0 var(--ring-w-2) var(--acc),
			var(--e-1);
	}
	.plus {
		grid-area: plus;
		display: flex;
	}
	/* An empty field keeps its hint on one line, cut short, so a narrow phone never shows half a second line. */
	textarea:placeholder-shown {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	@container (max-width: 30rem) {
		.count {
			display: none;
		}
	}
	.attach {
		grid-area: attach;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-2);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.thumb {
		position: relative;
		flex: none;
		width: var(--s-12);
		height: var(--s-12);
		margin: 0;
	}
	.thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		border-radius: var(--r-xs);
		box-shadow: var(--ring);
	}
	.drop {
		position: absolute;
		top: calc(var(--s-2) * -1);
		inset-inline-end: calc(var(--s-2) * -1);
		display: grid;
		place-items: center;
		width: var(--s-5);
		height: var(--s-5);
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: var(--ink);
		color: var(--card);
		box-shadow: var(--ring-gap);
		cursor: pointer;
	}
	/* The round Remove is small to see but larger to touch. */
	.drop::after {
		content: '';
		position: absolute;
		inset: calc(var(--s-2) * -1);
	}
	.drop:focus-visible,
	.gif:focus-visible,
	.send:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
	}
	.attach-words {
		display: grid;
		gap: var(--s-h);
		margin: 0;
		min-width: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.attach-words strong {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.tools {
		grid-area: tools;
		display: flex;
		align-items: center;
		gap: var(--s-h);
	}
	.gif {
		min-width: var(--icon-btn);
		min-height: var(--icon-btn);
		padding: 0 var(--s-1h);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--ease-out),
			color var(--dur-1) var(--ease-out);
	}
	.gif:hover {
		background: var(--sf2);
		color: var(--ink);
	}
	.entry {
		grid-area: entry;
		position: relative;
		min-width: 0;
	}
	textarea {
		display: block;
		width: 100%;
		min-height: var(--s-12);
		max-height: 10rem;
		box-sizing: border-box;
		padding: var(--s-3) var(--s-2) var(--s-2);
		resize: none;
		border: 0;
		outline: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-md);
		line-height: var(--lh-body);
	}
	textarea::placeholder {
		color: var(--ink2);
	}
	.go {
		grid-area: go;
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	/* Send: a round button in the button colour once there is something to send. */
	.send {
		display: grid;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: var(--btn);
		color: var(--btnink);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--ease-out),
			color var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-spring);
	}
	.send:hover:not(:disabled) {
		transform: translateY(calc(var(--s-h) * -0.5));
	}
	.send:active:not(:disabled) {
		transform: scale(0.94);
	}
	.send:disabled {
		background: var(--sf2);
		color: var(--ink2);
		cursor: default;
	}
	/* Mentions: a small card over the field, first names with their tinted initials. */
	.suggest {
		position: absolute;
		inset-inline: 0;
		bottom: calc(100% + var(--s-2));
		z-index: var(--z-menu);
		max-width: 20rem;
		padding: var(--s-1);
		border-radius: var(--r-sm);
		background: var(--card);
		box-shadow: var(--ring), var(--e-3);
	}
	.suggest-h {
		margin: 0;
		padding: var(--s-1) var(--s-2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.suggest ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.suggest li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--input-h);
		padding: 0 var(--s-2);
		border-radius: var(--r-xs);
		color: var(--ink);
		font-size: var(--t-base);
		cursor: pointer;
	}
	.suggest li.on {
		background: var(--accbg);
		color: var(--acc);
	}
	.ini {
		display: grid;
		place-items: center;
		width: var(--s-6);
		height: var(--s-6);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--hue);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		text-transform: uppercase;
	}
	.nm {
		flex: 1;
		min-width: 0;
		font-weight: var(--w-medium);
	}
	kbd {
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: var(--card);
		box-shadow: var(--ring-firm);
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-xs);
	}
	.under {
		display: flex;
		gap: var(--s-3);
		padding: 0 var(--s-2);
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.under p {
		margin: 0;
	}
	.count {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
	}
	.problem {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.count.low {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	@media (pointer: coarse) {
		.gif,
		.send {
			min-width: var(--tap);
			min-height: var(--tap);
		}
		.send {
			width: var(--tap);
			height: var(--tap);
		}
		.drop::after {
			inset: calc(var(--s-3) * -1);
		}
		.suggest li {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.well,
		.gif,
		.send {
			transition: none;
		}
		.send:hover:not(:disabled),
		.send:active:not(:disabled) {
			transform: none;
		}
	}
</style>
