<script lang="ts">
	// The messages of a room or a thread: runs by one writer, a day line, one "New" line, new ones
	// rise in, mine on the right. Each message has a hover and focus action pill (React, Reply in
	// thread, Pin, Take down, Hide, Report to the leaders); on a touch screen the pill is gone and a
	// visible More button in the run's foot, or a long press on the bubble, opens the same actions
	// in a Sheet with the quick reactions first. Reactions sit under the bubble, and a message with
	// replies has an "N replies" link. Everything is text and elements from `MessageBody`, never
	// {@html}. Report is on every shown message but the reader's own (step 4, `ReportSheet`).
	import { onDestroy, tick, untrack, type Snippet } from 'svelte';
	import { rise } from '#lib/motion.js';
	import { QUICK_REACTIONS, STATE_WORDS, place, type ChatMessage } from '#lib/chat.js';
	import { clock, coarsePointer, fullTime } from '#lib/chat-ui.js';
	import type { Feed } from '#lib/chat-client.svelte.js';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import IconButton from '../ui/IconButton.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import EmojiGlyph from './EmojiGlyph.svelte';
	import EmojiPicker from './EmojiPicker.svelte';
	import MessageBody from './MessageBody.svelte';
	import Reactions from './Reactions.svelte';
	import ReportSheet from './ReportSheet.svelte';
	import PictureTile from './PictureTile.svelte';
	import PictureViewer from './PictureViewer.svelte';
	import { viewerPics } from '#lib/chat-ui.js';

	let {
		feed,
		readUpTo,
		rootId = null,
		idPrefix = 'm',
		highlight = null,
		onreply,
		onedit,
		empty,
		label = 'Messages',
		moveToLibrary = false
	}: {
		/** Leaders who also upload to the library: the viewer offers "Move to the media library". */
		moveToLibrary?: boolean;
		feed: Feed;
		/** Messages after this id (not mine) get the "New" line; pass a huge number for none. */
		readUpTo: number;
		/** In a thread: the root message, followed by a count of replies. */
		rootId?: number | null;
		/** Prefix of each message's element id (`m12`), so a thread beside its room never repeats one. */
		idPrefix?: string;
		/** A message to scroll to and mark for a moment. */
		highlight?: number | null;
		/** Opens a thread (rooms only). */
		onreply?: (id: number) => void;
		/** A message the person chose to edit or that was refused: its words go back to the field. */
		onedit: (body: string) => void;
		empty?: Snippet;
		label?: string;
	} = $props();

	const placed = $derived(place(feed.messages, readUpTo, new Date().toISOString()));
	const pics = $derived(viewerPics(feed.messages));
	let viewer = $state<ReturnType<typeof PictureViewer>>();
	const replyCount = $derived(Math.max(0, feed.messages.length - 1));

	let list = $state<HTMLDivElement>();
	let near = true;
	let handled = false;
	let flash = $state<number | null>(null);
	let flashTimer: ReturnType<typeof setTimeout> | undefined;
	let note = $state('');
	let menu = $state<ChatMessage | null>(null);
	let menuOpen = $state(false);
	let pickerOpen = $state(false);
	let pickerFor = $state<number | null>(null);
	let pickerAnchor = $state<HTMLElement | null>(null);

	export function toEnd(smooth = false) {
		list?.scrollTo({ top: list.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
	}

	function onscroll() {
		if (list) near = list.scrollHeight - list.scrollTop - list.clientHeight < 96; // raw-ok: "near the end" in px, not a style
	}

	// New messages keep the end in view if the reader is near it; a #m<id> link opens at that one.
	let lastHighlight: number | null = null;
	$effect(() => {
		if (highlight !== lastHighlight) {
			lastHighlight = highlight;
			handled = false;
		}
	});
	$effect(() => {
		void feed.messages;
		void feed.pending.length;
		void feed.loaded;
		void highlight;
		untrack(() => {
			void tick().then(() => {
				if (!handled && highlight && feed.loaded) {
					const el = document.getElementById(`${idPrefix}${highlight}`);
					if (el) {
						handled = true;
						near = false;
						el.scrollIntoView({ block: 'center' });
						flash = highlight;
						flashTimer = setTimeout(() => (flash = null), 2200);
						return;
					}
				}
				if (near) toEnd();
			});
		});
	});
	onDestroy(() => clearTimeout(flashTimer));

	async function run(job: Promise<string | null>) {
		note = (await job) ?? '';
	}

	function toggle(id: number, emoji: string) {
		feed.recordEmoji(emoji);
		void run(feed.toggleReaction(id, emoji));
	}

	function openPicker(id: number, anchor: HTMLElement | null) {
		pickerFor = id;
		pickerAnchor = anchor;
		pickerOpen = true;
	}

	async function retry(key: number) {
		const r = await feed.retry(key);
		if (r && !r.ok && !r.keep) {
			note = r.message;
		}
	}

	// ---------- long press (touch) ----------

	let pressTimer: ReturnType<typeof setTimeout> | undefined;
	let pressAt = { x: 0, y: 0 };
	function pressStart(e: PointerEvent, m: ChatMessage) {
		if (e.pointerType !== 'touch' || !canAct(m)) return;
		pressAt = { x: e.clientX, y: e.clientY };
		clearTimeout(pressTimer);
		pressTimer = setTimeout(() => openMenu(m), 500); // raw-ok: the long-press delay in ms, not a style
	}
	function pressMove(e: PointerEvent) {
		if (Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 8) clearTimeout(pressTimer); // raw-ok: drag tolerance in px, not a style
	}
	const pressEnd = () => clearTimeout(pressTimer);

	function openMenu(m: ChatMessage) {
		menu = m;
		menuOpen = true;
	}

	let reporting = $state<ChatMessage | null>(null);
	let reportOpen = $state(false);
	function openReport(m: ChatMessage) {
		reporting = m;
		reportOpen = true;
	}

	// What can be done to one message. Anyone may report a shown message that is not their own.
	const canReport = (m: ChatMessage) => m.state === 'shown' && !m.mine;
	const canAct = (m: ChatMessage) =>
		m.state === 'shown'
			? feed.react || !!onreply || feed.pin || m.mine || feed.moderate || canReport(m)
			: feed.moderate && m.state === 'hidden';
	const canReply = (m: ChatMessage) => !!onreply && m.root == null && m.state === 'shown';
</script>

<div class="scroll" bind:this={list} {onscroll}>
	{#if feed.loaded && !feed.messages.length && !feed.pending.length}
		{@render empty?.()}
	{/if}
	<ol class="msgs" aria-live="polite" aria-label={label}>
		{#each placed as p (p.m.id)}
			{@const m = p.m}
			{#if p.day}
				<li class="day"><span>{p.day}</span></li>
			{/if}
			{#if p.isNew}
				<li class="new" in:rise><span>New</span></li>
			{/if}
			<li
				id="{idPrefix}{m.id}"
				in:rise
				class="msg"
				class:mine={m.mine}
				class:run={!p.startsRun}
				class:end={p.endsRun}
				class:quiet={m.state !== 'shown'}
				class:flash={flash === m.id}
			>
				{#if !m.mine}
					<span class="avatar" class:ghost={!p.startsRun} aria-hidden="true">
						{m.who.slice(0, 1)}
					</span>
				{/if}
				<div class="col">
					{#if p.startsRun && !m.mine}<span class="who">{m.who}</span>{/if}
					<div class="wrap">
						<div
							class="bubble"
							role="presentation"
							onpointerdown={(e) => pressStart(e, m)}
							onpointermove={pressMove}
							onpointerup={pressEnd}
							onpointercancel={pressEnd}
							oncontextmenu={(e) => coarsePointer() && e.preventDefault()}
						>
							{#if m.state !== 'shown' && !m.record}
								<p class="gone">{STATE_WORDS[m.state]}</p>
							{:else}
								{#if m.record}
									<p class="gone mark">
										{STATE_WORDS[m.state as 'down' | 'hidden']}. Leaders can still read it.
									</p>
								{/if}
								{#if m.pinned}
									<span class="pinned"><Icon name="pushpin" size={14} /> Pinned</span>
								{/if}
								{#if m.body}<MessageBody body={m.body} me={feed.me} />{/if}
								{#if m.picture}
									{@const pic = m.picture}
									<PictureTile picture={pic} onopen={(el) => viewer?.open(pic.id, el)} />
								{/if}
							{/if}
						</div>
						{#if canAct(m)}
							<div class="pill" role="toolbar" aria-label="Message actions">
								{#if m.state === 'shown'}
									{#if feed.react}
										<IconButton
											icon="smile"
											label="React"
											onclick={(e) => openPicker(m.id, e.currentTarget)}
										/>
									{/if}
									{#if canReply(m)}
										<IconButton
											icon="chat"
											label="Reply in thread"
											onclick={() => onreply?.(m.id)}
										/>
									{/if}
									{#if feed.pin}
										<IconButton
											icon="pushpin"
											label={m.pinned ? 'Unpin' : 'Pin'}
											onclick={() => run(feed.setPin(m.id, !m.pinned))}
										/>
									{/if}
									{#if m.mine}
										<IconButton
											icon="close"
											label="Take down"
											onclick={() => run(feed.act('takedown', m.id))}
										/>
									{/if}
									{#if feed.moderate}
										<IconButton
											icon="minus-circle"
											label="Hide"
											onclick={() => run(feed.act('hide', m.id))}
										/>
									{/if}
									{#if canReport(m)}
										<IconButton
											icon="flag"
											label="Report to the leaders"
											onclick={() => openReport(m)}
										/>
									{/if}
								{:else}
									<IconButton
										icon="check"
										label="Show again"
										onclick={() => run(feed.act('unhide', m.id))}
									/>
								{/if}
							</div>
						{/if}
					</div>
					{#if m.state === 'shown' && (m.reactions?.length ?? 0) > 0}
						<Reactions
							reactions={m.reactions ?? []}
							canReact={feed.react}
							ontoggle={(e) => toggle(m.id, e)}
							onadd={(el) => openPicker(m.id, el)}
						/>
					{/if}
					{#if canReply(m) && (m.replies ?? 0) > 0}
						<button type="button" class="replies" onclick={() => onreply?.(m.id)}>
							{m.replies}
							{m.replies === 1 ? 'reply' : 'replies'}{#if m.lastReplyAt}<span class="last">
									, last {clock(m.lastReplyAt)}
								</span>{/if}
						</button>
					{/if}
					{#if p.endsRun}
						<div class="foot">
							<time datetime={m.at} title={fullTime(m.at)}>{clock(m.at)}</time>
							{#if canAct(m)}
								<span class="more">
									<IconButton icon="more" label="More" onclick={() => openMenu(m)} />
								</span>
							{/if}
						</div>
					{/if}
				</div>
			</li>
			{#if rootId && m.id === rootId}
				<li class="day">
					<span>
						{replyCount === 1 ? '1 reply' : replyCount ? `${replyCount} replies` : 'No replies yet'}
					</span>
				</li>
			{/if}
		{/each}
		{#each feed.pending as p (p.key)}
			<li in:rise class="msg mine end sending" class:failed={p.failed}>
				<div class="col">
					<div class="bubble">
						{#if p.body}<MessageBody body={p.body} me={feed.me} />{/if}
						{#if p.picture}
							<PictureTile
								pending
								picture={{ url: p.picture.preview, alt: 'Your picture', width: 0, height: 0 }}
							/>
						{/if}
					</div>
					<div class="foot">
						{#if p.failed}
							<span>Not sent</span>
							<button type="button" class="link" onclick={() => retry(p.key)}>Try again</button>
							<button
								type="button"
								class="link"
								onclick={() => {
									onedit(p.body);
									feed.discard(p.key);
								}}
							>
								Edit
							</button>
						{:else}
							<span>Sending</span>
						{/if}
					</div>
				</div>
			</li>
		{/each}
	</ol>
	{#if note}
		<p class="note" role="status">{note}</p>
	{/if}
</div>

<EmojiPicker
	bind:open={pickerOpen}
	anchor={pickerAnchor}
	onpick={(e) => pickerFor !== null && toggle(pickerFor, e)}
/>

<PictureViewer
	bind:this={viewer}
	{pics}
	onmove={moveToLibrary ? (id) => feed.movePicture(id) : undefined}
/>

<ReportSheet
	bind:open={reportOpen}
	message={reporting}
	send={(id, reason) => feed.report(id, reason)}
/>

<Sheet bind:open={menuOpen} title="Message" closeLabel="Close">
	{#if menu}
		{@const m = menu}
		{#if m.state === 'shown' && feed.react}
			<div class="quick" role="group" aria-label="Quick reactions">
				{#each QUICK_REACTIONS as q (q)}
					<button
						type="button"
						class="q"
						aria-label="React with {q}"
						onclick={() => {
							menuOpen = false;
							toggle(m.id, q);
						}}
					>
						<EmojiGlyph value={q} />
					</button>
				{/each}
			</div>
		{/if}
		<div class="acts">
			{#if m.state === 'shown'}
				{#if feed.react}
					<Button
						variant="quiet"
						icon="smile"
						onclick={() => {
							menuOpen = false;
							openPicker(m.id, null);
						}}
					>
						More emoji
					</Button>
				{/if}
				{#if canReply(m)}
					<Button
						variant="quiet"
						icon="chat"
						onclick={() => {
							menuOpen = false;
							onreply?.(m.id);
						}}
					>
						Reply in thread
					</Button>
				{/if}
				{#if feed.pin}
					<Button
						variant="quiet"
						icon="pushpin"
						onclick={() => {
							menuOpen = false;
							void run(feed.setPin(m.id, !m.pinned));
						}}
					>
						{m.pinned ? 'Unpin' : 'Pin to the room'}
					</Button>
				{/if}
				{#if m.mine}
					<Button
						variant="quiet"
						icon="close"
						onclick={() => {
							menuOpen = false;
							void run(feed.act('takedown', m.id));
						}}
					>
						Take down
					</Button>
				{/if}
				{#if feed.moderate}
					<Button
						variant="quiet"
						icon="minus-circle"
						onclick={() => {
							menuOpen = false;
							void run(feed.act('hide', m.id));
						}}
					>
						Hide
					</Button>
				{/if}
				{#if canReport(m)}
					<Button
						variant="quiet"
						icon="flag"
						onclick={() => {
							menuOpen = false;
							openReport(m);
						}}
					>
						Report to the leaders
					</Button>
				{/if}
			{:else if feed.moderate && m.state === 'hidden'}
				<Button
					variant="quiet"
					icon="check"
					onclick={() => {
						menuOpen = false;
						void run(feed.act('unhide', m.id));
					}}
				>
					Show again
				</Button>
			{/if}
		</div>
	{/if}
</Sheet>

<style>
	.scroll {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--s-3) var(--s-4);
	}
	.msgs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		margin-top: auto;
	}
	.day,
	.new {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: var(--s-3) 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.day {
		justify-content: center;
	}
	.new::before,
	.new::after {
		content: '';
		flex: 1;
		height: 1px; /* raw-ok: a hairline */
		background: var(--acc);
		opacity: 0.35;
	}
	.new {
		color: var(--acc);
	}
	.msg {
		display: flex;
		align-items: flex-end;
		gap: var(--s-2);
		max-width: 100%;
		margin-top: var(--s-2);
		border-radius: var(--r-lg);
		transition: background var(--dur-3) var(--ease-out);
	}
	.msg.run {
		margin-top: 0;
	}
	.msg.mine {
		justify-content: flex-end;
	}
	.msg.flash {
		background: var(--accbg);
	}
	.avatar {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--s-6);
		height: var(--s-6);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		text-transform: uppercase;
		/* Beside the first line of the run's first bubble: under the name line, then centred on
		   a one-line bubble. The same spot whatever reactions or replies sit below. */
		align-self: flex-start;
		margin-top: calc(var(--s-4) + var(--s-1) + var(--s-2));
	}
	.avatar.ghost {
		visibility: hidden;
	}
	.col {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
		max-width: min(34rem, 86%);
	}
	.mine .col {
		justify-items: end;
	}
	.who {
		line-height: var(--s-4);
		padding-left: var(--s-3);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.wrap {
		position: relative;
		min-width: 0;
		max-width: 100%;
	}
	.bubble {
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-lg);
		background: var(--sf2);
		color: var(--ink);
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.mine .bubble {
		background: var(--accbg);
	}
	.msg.run .bubble {
		border-top-left-radius: var(--r-xs);
	}
	.msg:not(.end) .bubble {
		border-bottom-left-radius: var(--r-xs);
	}
	.mine.msg.run .bubble {
		border-top-left-radius: var(--r-lg);
		border-top-right-radius: var(--r-xs);
	}
	.mine.msg:not(.end) .bubble {
		border-bottom-left-radius: var(--r-lg);
		border-bottom-right-radius: var(--r-xs);
	}
	.quiet .bubble {
		background: transparent;
		border: 1px dashed var(--ink3); /* raw-ok: a hairline dash, the quiet look of a message that is gone */
	}
	.sending .bubble {
		opacity: 0.6;
	}
	.failed .bubble {
		opacity: 1;
		border: 1px dashed var(--ink2); /* raw-ok: a hairline dash: sent nowhere yet */
	}
	.gone {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.gone.mark {
		margin-bottom: var(--s-1);
		font-size: var(--t-xs);
	}
	.pinned {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		margin-bottom: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	/* The hover pill: it sits on the bubble's top corner and shows on hover or focus inside. */
	.pill {
		position: absolute;
		top: calc(var(--s-6) * -1);
		inset-inline-end: var(--s-2);
		z-index: var(--z-sticky);
		display: flex;
		align-items: center;
		padding: var(--s-1);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-1);
		opacity: 0;
		pointer-events: none;
		transition: opacity var(--dur-1) var(--ease-out);
	}
	.mine .pill {
		inset-inline-end: auto;
		inset-inline-start: var(--s-2);
	}
	.msg:hover .pill,
	.msg:focus-within .pill {
		opacity: 1;
		pointer-events: auto;
	}
	.replies {
		justify-self: start;
		margin: 0;
		padding: var(--s-1) var(--s-2);
		border: 0;
		border-radius: var(--r-xs);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.mine .replies {
		justify-self: end;
	}
	.replies:hover {
		background: var(--accbg);
	}
	.replies:focus-visible,
	.link:focus-visible,
	.q:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
		border-radius: var(--r-xs);
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		align-items: center;
		padding: 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.more {
		display: none;
	}
	.link {
		min-height: var(--icon-btn);
		margin-block: calc(var(--s-2) * -1);
		padding: 0 var(--s-1);
		border: 0;
		background: transparent;
		color: var(--ink2);
		font: inherit;
		text-decoration: underline;
		text-underline-offset: 0.15em; /* raw-ok: underline gap, a type detail */
		cursor: pointer;
	}
	.link:hover {
		color: var(--ink);
	}
	.note {
		margin: var(--s-2) 0 0;
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.quick {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-bottom: var(--s-3);
	}
	.q {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf2);
		font-size: var(--t-lg);
		cursor: pointer;
	}
	.acts {
		display: grid;
		gap: var(--s-1);
	}
	@media (pointer: coarse) {
		.pill {
			display: none;
		}
		.more {
			display: inline-flex;
			margin-block: calc(var(--s-2) * -1);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pill,
		.bubble,
		.msg {
			transition: none;
		}
	}
</style>
