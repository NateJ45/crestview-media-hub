<script lang="ts">
	// The message field of a room or a thread: the step-1 well (grows to 10rem), an emoji button, a
	// GIF button, Send. Enter sends with a mouse and keyboard, Shift+Enter is a new line; on a touch
	// screen Enter is always a new line. Typing @ and letters suggests first names already seen in
	// the room (never a fetched list). A refusal the person can fix puts their words back with the
	// reason under the field, calmly (never red); a dropped connection keeps the line as "Not sent".
	import { onDestroy, untrack } from 'svelte';
	import { MAX_BODY, PICTURE_MIMES, PICTURE_WORDS, gifToken } from '#lib/chat.js';
	import { giphyToken } from '#lib/giphy.js';
	import { preparePicture } from '#lib/chat-picture.js';
	import { coarsePointer } from '#lib/chat-ui.js';
	import type { SendResult } from '#lib/chat-client.svelte.js';
	import Button from '../ui/Button.svelte';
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
		onpicture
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
						<Icon name="close" size={14} stroke={2.6} />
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
	<div class="well">
		<div class="tools" bind:this={tools}>
			{#if onpicture}
				<IconButton
					icon="image"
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
			{/if}
			<IconButton icon="smile" label="Add an emoji" onclick={() => (emojiOpen = true)} />
			<button type="button" class="gif" aria-label="Add a GIF" onclick={() => (gifOpen = true)}>
				GIF
			</button>
		</div>
		<div class="entry">
			{#if listOpen}
				<ul class="suggest" id="{uid}-s" role="listbox" aria-label="People to mention">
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
							@{n}
						</li>
					{/each}
				</ul>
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
		<Button type="submit" size="sm" disabled={!text.trim() && !picture}>Send</Button>
	</div>
	<div class="under">
		{#if problem}
			<p class="problem" role="alert">{problem}</p>
		{:else}
			<p class="hint">{hint}</p>
		{/if}
		<span class="count" class:low={left < 100} aria-live="polite">
			{left < 200 ? `${left} left` : ''}
		</span>
	</div>
</form>

<EmojiPicker bind:open={emojiOpen} anchor={tools} onpick={insert} />
<GifShelf bind:open={gifOpen} onpick={sendGif} onpickgiphy={sendGiphy} />

<style>
	.composer {
		display: grid;
		gap: var(--s-1);
		width: 100%;
	}
	.well {
		display: flex;
		align-items: flex-end;
		gap: var(--s-1);
		padding: var(--s-1) var(--s-1) var(--s-1) var(--s-1);
		background: var(--card);
		border: 1px solid var(--ink3); /* raw-ok: the field edge, as every kit input */
		border-radius: var(--r-lg);
		transition: border-color var(--dur-1) var(--ease-out);
	}
	.well:focus-within {
		border-color: var(--acc);
		outline: 2px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the field */
	}
	/* The picture waiting to go: a thumbnail with a corner Remove, and what happens next. */
	.attach {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-2);
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	.thumb {
		position: relative;
		flex: none;
		width: var(--s-16);
		height: var(--s-16);
		margin: 0;
	}
	.thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		border-radius: var(--r-sm);
		box-shadow: var(--ring);
	}
	.drop {
		position: absolute;
		top: calc(var(--s-2) * -1);
		inset-inline-end: calc(var(--s-2) * -1);
		display: grid;
		place-items: center;
		width: var(--s-6);
		height: var(--s-6);
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: var(--ink);
		color: var(--card);
		box-shadow: var(--e-1);
		cursor: pointer;
	}
	/* The round Remove is small to see but 44px to touch. */
	.drop::after {
		content: '';
		position: absolute;
		inset: calc(var(--s-2) * -1);
	}
	.drop:focus-visible {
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
		line-height: var(--lh-body);
	}
	.attach-words strong {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.tools {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-1);
		min-height: calc(var(--input-h) - var(--s-2));
	}
	.gif {
		min-height: var(--icon-btn);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-xs);
		background: var(--sf2);
		box-shadow: var(--ring);
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		cursor: pointer;
	}
	.gif:hover {
		color: var(--ink);
		box-shadow: var(--ring-firm);
	}
	.gif:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
	}
	.entry {
		position: relative;
		flex: 1;
		min-width: 0;
	}
	textarea {
		display: block;
		width: 100%;
		min-height: calc(var(--input-h) - var(--s-2));
		max-height: 10rem;
		box-sizing: border-box;
		padding: var(--s-2) var(--s-1) 0;
		resize: none;
		border: 0;
		outline: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		line-height: var(--lh-body);
	}
	.suggest {
		position: absolute;
		inset-inline: 0;
		bottom: calc(100% + var(--s-2));
		z-index: var(--z-menu);
		margin: 0;
		padding: var(--s-1);
		list-style: none;
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-3);
	}
	.suggest li {
		display: flex;
		align-items: center;
		min-height: var(--input-h);
		padding: 0 var(--s-3);
		border-radius: var(--r-xs);
		color: var(--ink);
		font-size: var(--t-base);
		cursor: pointer;
	}
	.suggest li.on {
		background: var(--accbg);
		color: var(--acc);
	}
	.under {
		display: flex;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--s-4);
		padding: 0 var(--s-1);
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.under p {
		margin: 0;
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
		.gif {
			min-height: var(--tap);
		}
		.drop::after {
			inset: calc(var(--s-3) * -1);
		}
		.suggest li {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.well {
			transition: none;
		}
	}
</style>
