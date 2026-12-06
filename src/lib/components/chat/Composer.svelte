<script lang="ts">
	// The message bar of a room or a thread (build A1, DESIGN.md "Message bar and picker"): one
	// rounded pill. A + at the start opens the + sheet (it turns into an X while the sheet is open),
	// then the words ("Message #room"), then one button for emoji and GIFs (a keyboard while the
	// picker is open, to go back to typing), the voice slot and Send. Enter sends with a mouse and
	// keyboard, Shift+Enter is a new line; on a touch screen Enter is always a new line. Ctrl+B and
	// Ctrl+I wrap the selected words in ** and *. Typing @ suggests first names already seen in the
	// room (never a fetched list). A room's unsent words are its draft, kept in D1 for the person
	// (so they come back on another device) and cleared by the server when the message goes. A
	// reply shows "Replying to Sam" over the pill until it is sent or cancelled (Esc). A refusal the
	// person can fix puts their words back with the reason under the field, calmly (never red).
	// Build A2: files (the + sheet, dropped on the bar or pasted) upload at once into a tray over the
	// pill with their progress and go with the next Send; a poll and an event card come from the +
	// sheet; in a room with no voice call the voice slot records a voice message.
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import { MAX_BODY, PICTURE_WORDS } from '#lib/chat.js';
	import { MAX_ALT, MAX_DRAFT, wrapSelection, type RefView } from '#lib/chat-prefs.js';
	import { saveDraft } from '#lib/chat-me.js';
	import { roomMemory } from '#lib/chat-instant-client.js';
	import { preparePicture } from '#lib/chat-picture.js';
	import { coarsePointer, toneOf } from '#lib/chat-ui.js';
	import type { Extra, OutPicture, SendResult } from '#lib/chat-client.svelte.js';
	import {
		FILE_KIND_WORDS,
		FILE_TYPES,
		FILE_WORDS,
		MAX_FILES,
		extOf,
		sizeWords
	} from '#lib/chat-attach.js';
	import { prepareFile, uploadFile, voiceName } from '#lib/chat-upload.js';
	import type { PollInput } from '#lib/chat-poll.js';
	import Icon from '../Icon.svelte';
	import { expand, rise } from '#lib/motion.js';
	import ChatPicker, { type PickerTab } from './ChatPicker.svelte';
	import PlusSheet from './PlusSheet.svelte';
	import PollMaker from './PollMaker.svelte';
	import CardPicker from './CardPicker.svelte';
	import VoiceRecorder from './VoiceRecorder.svelte';

	type Reply = Pick<RefView, 'id' | 'who' | 'words' | 'picture'>;

	let {
		onsend,
		onemoji,
		placeholder = 'Write a message',
		hint = '',
		names = [],
		onpicture,
		onthread,
		room = '',
		draft = '',
		voice,
		onextra,
		voiceNotes = false
	}: {
		/** Send words, as a reply to `ref` when the person picked Reply on a message. */
		onsend: (body: string, ref: number | null) => Promise<SendResult>;
		/**
		 * Send one picture with the field's words as its caption. Without it there is no picture in
		 * the + sheet (a room closed to pictures for this person, or a thread panel).
		 */
		onpicture?: (picture: OutPicture, caption: string, ref: number | null) => Promise<SendResult>;
		/** Send what is typed, then open that message's thread (the + sheet's Thread). */
		onthread?: (body: string) => Promise<void>;
		/** An emoji was picked (so it counts toward Frequently used). */
		onemoji?: (emoji: string) => void;
		placeholder?: string;
		/** One quiet line under the field when there is no problem to show. */
		hint?: string;
		/** First names to suggest after @ (the authors and reactors already loaded). */
		names?: string[];
		/** The room id: with it, unsent words are kept as the room's draft (D1, per person). */
		room?: string;
		/** The draft the page brought, put back into the field once. */
		draft?: string;
		/** A slot before Send for voice (the voice call in a voice room). */
		voice?: Snippet;
		/** Build A2: send words with files, a poll or a card (`feed.sendWith`). */
		onextra?: (
			body: string,
			extra: Extra,
			extraWords: string,
			ref: number | null
		) => Promise<SendResult>;
		/** Record voice messages in the voice slot (rooms without a voice call). */
		voiceNotes?: boolean;
	} = $props();

	const uid = $props.id();
	// svelte-ignore state_referenced_locally
	let text = $state(draft.slice(0, MAX_BODY));
	let problem = $state('');
	let field = $state<HTMLTextAreaElement>();
	let pill = $state<HTMLElement>();
	let plusBtn = $state<HTMLElement>();
	let plusOpen = $state(false);
	let pickOpen = $state(false);
	let pickTab = $state<PickerTab>('emoji');
	let caret = $state(0);
	let active = $state(0);
	let dismissed = $state(false);
	let reply = $state<Reply | null>(null);

	const left = $derived(MAX_BODY - [...text].length);
	const hasPlus = $derived(!!onpicture || !!onthread || (!!onextra && !!room));

	// ---------- the draft ----------
	// svelte-ignore state_referenced_locally
	let saved = draft;
	let timer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		const now = text;
		if (!room) return;
		// The tab's room memory shows this room again from a copy (chat-instant.ts): tell it what
		// the field holds now, so coming back never puts older words in it.
		roomMemory?.draft(room, now);
		untrack(() => {
			clearTimeout(timer);
			if (now === saved) return;
			timer = setTimeout(() => {
				const body = now.slice(0, MAX_DRAFT);
				void saveDraft(room, body).then((ok) => ok && (saved = body));
			}, 900);
		});
	});
	/** Sent: the server has cleared the draft with the message, so nothing more to save. */
	function sentDraft() {
		clearTimeout(timer);
		saved = '';
	}

	// ---------- a picture ----------
	let picture = $state<{ blob: Blob; name: string; preview: string } | null>(null);
	let alt = $state('');
	let spoiler = $state(false);
	let preparing = $state(false);

	function clearPicture() {
		if (picture) URL.revokeObjectURL(picture.preview);
		picture = null;
		alt = '';
		spoiler = false;
	}

	async function takePicture(file: File | Blob | null | undefined, words = '') {
		if (!file || !onpicture) return;
		problem = '';
		preparing = true;
		const r = await preparePicture(file);
		preparing = false;
		if (!r.ok) {
			problem = PICTURE_WORDS[r.problem];
			return;
		}
		clearPicture();
		picture = { blob: r.blob, name: r.name, preview: URL.createObjectURL(r.blob) };
		alt = words.slice(0, MAX_ALT);
		queueMicrotask(() => field?.focus());
	}

	// A picture pasted into the field is attached the same way (the + sheet stays the main way).
	function paste(e: ClipboardEvent) {
		// Other files (a document copied in the file manager) go to the tray.
		const other = [...(e.clipboardData?.files ?? [])].filter((f) => !f.type.startsWith('image/'));
		if (other.length && canFiles) {
			e.preventDefault();
			void addFiles(other);
			return;
		}
		if (!onpicture) return;
		const item = [...(e.clipboardData?.items ?? [])].find(
			(i) => i.kind === 'file' && i.type.startsWith('image/')
		);
		if (!item) return;
		e.preventDefault();
		void takePicture(item.getAsFile());
	}
	onDestroy(() => {
		tray = [];
		clearPicture();
		clearTimeout(timer);
	});

	// ---------- files (build A2) ----------
	type TrayFile = {
		key: number;
		name: string;
		bytes: number;
		share: number;
		id?: string;
		problem?: string;
	};
	let tray = $state<TrayFile[]>([]);
	let trayKey = 0;
	let dragging = $state(false);
	const uploading = $derived(tray.some((t) => !t.id && !t.problem));
	const readyIds = $derived(tray.filter((t) => t.id).map((t) => t.id as string));
	const canFiles = $derived(!!onextra && !!room);

	function iconOf(name: string) {
		return FILE_KIND_WORDS[FILE_TYPES[extOf(name)]?.kind ?? 'document'].icon;
	}
	function patch(key: number, p: Partial<TrayFile>) {
		tray = tray.map((t) => (t.key === key ? { ...t, ...p } : t));
	}
	async function addFiles(list: File[]) {
		if (!canFiles) return;
		problem = '';
		const room_ = room;
		const room_free = MAX_FILES - tray.filter((t) => !t.problem).length;
		if (list.length > room_free) problem = FILE_WORDS.many;
		for (const file of list.slice(0, Math.max(0, room_free))) {
			const key = ++trayKey;
			tray = [...tray, { key, name: file.name || 'file', bytes: file.size, share: 0 }];
			void (async () => {
				const r = await prepareFile(file);
				if (!r.ok) return patch(key, { problem: r.message });
				patch(key, { name: r.name, bytes: r.blob.size });
				const u = await uploadFile(room_, r.blob, r.name, {}, (share) => patch(key, { share }));
				if (!tray.some((t) => t.key === key)) return; // removed while it went up
				patch(key, u.ok ? { id: u.id, share: 1, bytes: u.bytes } : { problem: u.message });
			})();
		}
		queueMicrotask(() => field?.focus());
	}
	function dropFile(key: number) {
		tray = tray.filter((t) => t.key !== key);
		if (!tray.length) problem = '';
	}
	function dragover(e: DragEvent) {
		if (!canFiles || !e.dataTransfer?.types.includes('Files')) return;
		e.preventDefault();
		dragging = true;
	}
	function dropped(e: DragEvent) {
		dragging = false;
		if (!canFiles) return;
		const list = [...(e.dataTransfer?.files ?? [])];
		if (!list.length) return;
		e.preventDefault();
		void addFiles(list);
	}

	async function sendExtra(body: string, extra: Extra, words: string): Promise<string | null> {
		if (!onextra) return 'This room cannot take that.';
		const ref = reply?.id ?? null;
		const r = await onextra(body, extra, words, ref);
		if (!r.ok) return r.message;
		reply = null;
		return null;
	}

	// ---------- a voice message (build A2) ----------
	let voiceBusy = $state(false);
	async function sendVoice(blob: Blob, durationMs: number) {
		if (!onextra || !room) return;
		problem = '';
		voiceBusy = true;
		const u = await uploadFile(room, blob, voiceName(blob.type), { voice: true, durationMs });
		voiceBusy = false;
		if (!u.ok) {
			problem = u.message;
			return;
		}
		const r = await sendExtra('', { files: [u.id] }, 'Voice message');
		if (r) problem = r;
	}

	// ---------- a poll and an event card (build A2) ----------
	let pollOpen = $state(false);
	let cardOpen = $state(false);
	function makePoll(poll: PollInput) {
		return sendExtra('', { poll }, 'Poll: ' + poll.question);
	}
	async function shareCard(p: { kind: 'event' | 'shoot'; id: string; title: string }) {
		const body = text.trim();
		const r = await sendExtra(body, { card: { kind: p.kind, id: p.id } }, p.title);
		if (!r && body) {
			text = '';
			sentDraft();
			resize();
		}
		return r;
	}

	// ---------- mentions ----------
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

	// ---------- what the room can ask of the bar ----------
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
	/** Reply to one message: the line over the pill names them, and the send carries its id. */
	export function quote(m: Reply) {
		reply = m;
		queueMicrotask(() => field?.focus());
	}

	function resize() {
		if (!field) return;
		field.style.height = 'auto';
		field.style.height = `${Math.min(field.scrollHeight, 160)}px`; // raw-ok: 10rem cap, as the field's max-height
	}
	$effect(() => {
		// A restored draft opens at its own height, and a sent one shrinks back: this runs after
		// the field holds the new words, which a resize() straight after `text = ''` does not.
		void text;
		if (field) untrack(resize);
	});

	function sync() {
		caret = field?.selectionStart ?? text.length;
	}

	async function submit(raw: string, restore: boolean) {
		const body = raw.trim();
		const ref = reply?.id ?? null;
		if (picture && restore && onpicture) {
			// The picture leaves the bar at once; it shows as "Sending" in the list.
			const pic: OutPicture = {
				blob: picture.blob,
				name: picture.name,
				alt: alt.trim(),
				spoiler
			};
			URL.revokeObjectURL(picture.preview);
			picture = null;
			alt = '';
			spoiler = false;
			problem = '';
			text = '';
			reply = null;
			resize();
			const r = await onpicture(pic, body, ref);
			if (r.ok) sentDraft();
			else {
				problem = r.message;
				if (!r.keep && !text) {
					text = body;
					queueMicrotask(resize);
				}
			}
			return;
		}
		if (tray.length && restore && onextra) {
			// Files go with the words once every one is up; a failed one stays to be removed.
			if (uploading) {
				problem = 'Wait for the files to finish, then send.';
				return;
			}
			const ids = readyIds;
			if (!ids.length) {
				problem = 'Remove the files that could not go, then send.';
				return;
			}
			tray = [];
			problem = '';
			text = '';
			reply = null;
			resize();
			const words = ids.length === 1 ? 'A file' : `${ids.length} files`;
			const r = await onextra(body, { files: ids }, words, ref);
			if (r.ok) sentDraft();
			else {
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
		reply = null;
		const r = await onsend(body, ref);
		if (r.ok) {
			if (restore) sentDraft();
			return;
		}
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

	async function startThread() {
		const body = text.trim();
		if (!onthread) return;
		if (!body) {
			problem = 'Type the first words of the thread, then pick Thread.';
			field?.focus();
			return;
		}
		problem = '';
		text = '';
		reply = null;
		resize();
		sentDraft();
		await onthread(body);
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

	function mark(m: '**' | '*') {
		if (!field) return;
		const r = wrapSelection(text, field.selectionStart, field.selectionEnd, m);
		if ([...r.text].length > MAX_BODY) return;
		text = r.text;
		queueMicrotask(() => {
			field?.setSelectionRange(r.start, r.end);
			sync();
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
		if (e.key === 'Escape' && reply) {
			e.preventDefault();
			e.stopPropagation();
			reply = null;
			return;
		}
		if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
			const k = e.key.toLowerCase();
			if (k === 'b' || k === 'i') {
				e.preventDefault();
				mark(k === 'b' ? '**' : '*');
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
		if ([...text].length + [...add].length > MAX_BODY) return;
		text = text.slice(0, s) + add + text.slice(t);
		const at = s + add.length;
		onemoji?.(emoji);
		queueMicrotask(() => {
			// On a phone the sheet stays over the keyboard; the field takes focus when it closes.
			if (!coarsePointer()) field?.focus();
			field?.setSelectionRange(at, at);
			caret = at;
			resize();
		});
	}

	function togglePicker() {
		if (pickOpen) {
			pickOpen = false;
			field?.focus();
			return;
		}
		plusOpen = false;
		pickOpen = true;
	}
	function togglePlus() {
		pickOpen = false;
		plusOpen = !plusOpen;
	}
</script>

<form
	class="composer"
	class:dragging
	onsubmit={send}
	data-tour="chat-composer"
	ondragover={dragover}
	ondragleave={() => (dragging = false)}
	ondrop={dropped}
>
	{#if reply}
		<div class="reply" transition:expand>
			<Icon name="reply" size={16} />
			<p class="reply-words">
				Replying to <strong>{reply.who}</strong>
				<span class="reply-say">{reply.picture && !reply.words ? 'Picture' : reply.words}</span>
			</p>
			<button
				type="button"
				class="x"
				aria-label="Cancel the reply"
				onclick={() => {
					reply = null;
					field?.focus();
				}}
			>
				<Icon name="close" size={14} stroke={2.4} />
			</button>
		</div>
	{/if}
	{#if picture || preparing}
		<div class="attach" transition:expand>
			{#if picture}
				<figure class="thumb" class:veiled={spoiler} in:rise>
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
				<div class="attach-fields">
					<label class="alt-label" for="{uid}-alt">Describe the picture</label>
					<input
						id="{uid}-alt"
						class="alt"
						type="text"
						maxlength={MAX_ALT}
						bind:value={alt}
						placeholder="What is in it, for people using a screen reader"
						autocomplete="off"
					/>
					<label class="spoil">
						<input type="checkbox" bind:checked={spoiler} />
						<span>Hide behind “Tap to show”</span>
					</label>
				</div>
			{:else}
				<p class="attach-words">Getting the picture ready…</p>
			{/if}
		</div>
	{/if}
	{#if tray.length}
		<ul class="tray" transition:expand aria-label="Files to send">
			{#each tray as t (t.key)}
				<li class="tf" in:rise>
					<span class="tf-ic" aria-hidden="true"><Icon name={iconOf(t.name)} size={18} /></span>
					<span class="tf-words">
						<span class="tf-name">{t.name}</span>
						<span class="tf-meta">
							{#if t.problem}{t.problem}{:else if t.id}{sizeWords(t.bytes)}{:else}Sending, {Math.round(
									t.share * 100
								)}%{/if}
						</span>
						{#if !t.id && !t.problem}
							<progress max="1" value={t.share} aria-label="Sending {t.name}"></progress>
						{/if}
					</span>
					<button
						type="button"
						class="x"
						aria-label="Remove {t.name}"
						onclick={() => dropFile(t.key)}
					>
						<Icon name="close" size={14} stroke={2.4} />
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	{#if dragging}<p class="drop-here" aria-hidden="true">Drop files to add them</p>{/if}
	<label class="visually-hidden" for="{uid}-f">Message</label>
	<div class="pill" bind:this={pill} class:filled={!!text.trim() || !!picture || !!tray.length}>
		{#if hasPlus}
			<button
				type="button"
				class="round plus"
				class:on={plusOpen}
				bind:this={plusBtn}
				aria-label={plusOpen
					? 'Close'
					: canFiles
						? 'Add files, a poll or a picture'
						: 'Add a picture or start a thread'}
				aria-expanded={plusOpen}
				aria-haspopup="dialog"
				onclick={togglePlus}
				data-tour="chat-picture"
			>
				<Icon name="plus" size={20} stroke={2.4} />
			</button>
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
		<span class="count" class:low={left < 100} aria-live="polite">
			{left < 200 ? `${left} left` : ''}
		</span>
		<button
			type="button"
			class="round pick"
			class:on={pickOpen}
			aria-label={pickOpen ? 'Back to typing' : 'Emoji and GIFs'}
			aria-expanded={pickOpen}
			aria-haspopup="dialog"
			onclick={togglePicker}
			data-tour="chat-picker"
		>
			<Icon name={pickOpen ? 'keyboard' : 'smile'} size={22} />
		</button>
		{#if voice}
			{@render voice()}
		{:else if voiceNotes && onextra && room && !text.trim() && !tray.length && !picture}
			{#if voiceBusy}
				<span class="vbusy" role="status">Sending…</span>
			{:else}
				<VoiceRecorder
					onrecorded={(b, ms) => void sendVoice(b, ms)}
					onproblem={(w) => (problem = w)}
				/>
			{/if}
		{/if}
		<button
			type="submit"
			class="send"
			disabled={(!text.trim() && !picture && !tray.length) || uploading}
			aria-label="Send"
		>
			<Icon name="arrow-up" size={20} stroke={2.4} />
		</button>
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

<ChatPicker
	bind:open={pickOpen}
	bind:tab={pickTab}
	anchor={pill}
	onemoji={insert}
	ongif={(token) => void submit(token, false)}
/>
{#if hasPlus}
	<PlusSheet
		bind:open={plusOpen}
		anchor={plusBtn}
		onpicture={onpicture ? (file, words) => void takePicture(file, words) : undefined}
		onthread={onthread ? () => void startThread() : undefined}
		onfiles={canFiles ? (list) => void addFiles(list) : undefined}
		onpoll={canFiles ? () => (pollOpen = true) : undefined}
		oncard={canFiles ? () => (cardOpen = true) : undefined}
	/>
{/if}
{#if canFiles}
	<PollMaker bind:open={pollOpen} {room} onmake={makePoll} />
	<CardPicker bind:open={cardOpen} {room} onpick={shareCard} />
{/if}

<style>
	.composer {
		position: relative;
		container-type: inline-size;
		display: grid;
		gap: var(--s-1);
		width: 100%;
	}
	/* The pill: + at the start, the words, then emoji and GIFs, voice and Send. */
	.pill {
		display: flex;
		align-items: flex-end;
		gap: var(--s-h);
		padding: var(--s-1);
		background: var(--sf2);
		border-radius: calc(var(--input-h) / 2 + var(--s-1));
		box-shadow: var(--ring);
		transition:
			box-shadow var(--dur-1) var(--ease-out),
			background var(--dur-1) var(--ease-out);
	}
	.pill:focus-within {
		background: var(--card);
		box-shadow:
			inset 0 0 0 var(--ring-w-2) var(--acc),
			var(--e-1);
	}
	/* Round tool buttons: + (an X while its sheet is open) and emoji (a keyboard while open). */
	.round {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--ink2);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--ease-out),
			color var(--dur-1) var(--ease-out);
	}
	.round:hover {
		background: var(--sf);
		color: var(--ink);
	}
	.plus {
		background: var(--card);
		color: var(--ink);
		box-shadow: var(--ring);
	}
	.plus :global(svg) {
		transition: transform var(--dur-2) var(--ease-spring);
	}
	.plus.on :global(svg) {
		transform: rotate(45deg);
	}
	.round.on {
		background: var(--accbg);
		color: var(--acc);
	}
	.entry {
		position: relative;
		flex: 1;
		min-width: 0;
	}
	textarea {
		display: block;
		width: 100%;
		min-height: var(--icon-btn);
		max-height: 10rem;
		box-sizing: border-box;
		padding: var(--s-2) var(--s-1);
		resize: none;
		border: 0;
		outline: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-md);
		line-height: var(--lh-snug);
	}
	textarea::placeholder {
		color: var(--ink2);
	}
	/* An empty field keeps its hint on one line, cut short, so a narrow phone never shows half a second line. */
	textarea:placeholder-shown {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.count {
		align-self: center;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
	}
	.count:empty {
		display: none;
	}
	.count.low {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	@container (max-width: 30rem) {
		.count {
			display: none;
		}
	}
	/* Send: a round button in the button colour once there is something to send. */
	.send {
		flex: none;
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
		background: transparent;
		color: var(--ink2);
		cursor: default;
	}
	/* Replying to: a quiet line over the pill. */
	.reply {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		padding: 0 var(--s-1) 0 var(--s-3);
		min-height: var(--icon-btn);
		border-radius: var(--r-lg);
		background: var(--sf2);
		color: var(--ink2);
	}
	.reply-words {
		flex: 1;
		min-width: 0;
		margin: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-size: var(--t-sm);
	}
	.reply-words strong {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.reply-say {
		margin-inline-start: var(--s-1);
	}
	.x {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--ink2);
		cursor: pointer;
	}
	.x:hover {
		background: var(--sf);
		color: var(--ink);
	}
	/* A picture waiting to go: its thumbnail, the alt words and the spoiler switch. */
	.attach {
		display: flex;
		align-items: flex-start;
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
		transition: filter var(--dur-2) var(--ease-out);
	}
	.thumb.veiled img {
		filter: blur(var(--s-2));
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
	.attach-fields {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: var(--s-1);
	}
	.alt-label {
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.alt {
		width: 100%;
		min-height: var(--input-h);
		box-sizing: border-box;
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--card);
		box-shadow: var(--ring);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
	}
	.alt::placeholder {
		color: var(--ink2);
	}
	.spoil {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--input-h);
		color: var(--ink);
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.spoil input {
		width: var(--s-5);
		height: var(--s-5);
		margin: 0;
		accent-color: var(--acc);
	}
	.tray {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: var(--s-1);
		border-radius: var(--r-lg);
		background: var(--sf2);
		list-style: none;
	}
	.tf {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--input-h);
		padding-inline-start: var(--s-1);
	}
	.tf-ic {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		border-radius: var(--r-sm);
		background: var(--card);
		color: var(--ink2);
	}
	.tf-words {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.tf-name {
		overflow: hidden;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tf-meta {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
	}
	.tf progress {
		width: 100%;
		height: var(--s-1);
		accent-color: var(--acc);
	}
	.drop-here {
		margin: 0;
		padding: var(--s-2);
		border-radius: var(--r-lg);
		background: var(--accbg);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-align: center;
	}
	.composer.dragging .pill {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--acc);
	}
	.vbusy {
		align-self: center;
		padding-inline: var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.attach-words {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.round:focus-visible,
	.drop:focus-visible,
	.x:focus-visible,
	.send:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
	}
	.alt:focus-visible {
		outline: 0;
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--acc);
	}
	/* Mentions: a small card over the field, first names with their tinted initials. */
	.suggest {
		position: absolute;
		inset-inline: 0;
		bottom: calc(100% + var(--s-3));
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
	.problem {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	@media (pointer: coarse) {
		.round,
		.send,
		.x {
			width: var(--tap);
			height: var(--tap);
		}
		.pill {
			border-radius: calc(var(--tap) / 2 + var(--s-1));
		}
		textarea {
			min-height: var(--tap);
			padding-block: var(--s-2h);
		}
		.drop::after {
			inset: calc(var(--s-3) * -1);
		}
		.suggest li,
		.alt,
		.spoil {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pill,
		.round,
		.send,
		.thumb img,
		.plus :global(svg) {
			transition: none;
		}
		.send:hover:not(:disabled),
		.send:active:not(:disabled) {
			transform: none;
		}
	}
</style>
