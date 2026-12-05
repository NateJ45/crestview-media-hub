<script lang="ts">
	// "Talk about this": one conversation beside a shoot or an event (docs/CHAT-PLAN.md, DESIGN.md
	// "Chat"). A Sheet: a bottom sheet on phones, a drawer from the right from 1024px, with the
	// composer docked in its footer. Messages come from the hub's JSON door (/my/chat/<kind>/<id>);
	// the socket only nudges with a counter, then this asks the hub again. First names only.
	// Everything is drawn as text and links built from `segments` (never {@html}).
	import { onDestroy, untrack } from 'svelte';
	import { page } from '$app/state';
	import { rise } from '#lib/motion.js';
	import {
		LEADERS_READ_WORDS,
		MAX_BODY,
		STATE_WORDS,
		place,
		segments,
		type ChatMessage,
		type ThreadKind
	} from '#lib/chat.js';
	import { sendReport } from '#lib/chat-client.svelte.js';
	import Icon from '../Icon.svelte';
	import { toneOf } from '#lib/chat-ui.js';
	import Sheet from '../ui/Sheet.svelte';
	import ReportSheet from './ReportSheet.svelte';

	let {
		kind,
		id,
		open = $bindable(false),
		title = 'Talk about this',
		subtitle
	}: {
		kind: ThreadKind;
		id: string;
		open?: boolean;
		title?: string;
		subtitle?: string;
	} = $props();

	const url = $derived(`/my/chat/${kind}/${encodeURIComponent(id)}`);
	const POLL_MS = 20_000;

	interface Reply {
		messages: ChatMessage[];
		rev: number;
		readUpTo: number;
		mayPost: boolean;
		moderate: boolean;
		ticket: string | null;
	}
	/** A message on its way: shown at once, dimmed, with Try again if it fails. */
	interface Pending {
		key: number;
		body: string;
		failed: boolean;
	}

	let messages = $state<ChatMessage[]>([]);
	let pending = $state<Pending[]>([]);
	let loaded = $state(false);
	let gone = $state(false);
	let mayPost = $state(false);
	let moderate = $state(false);
	/** Where this person had read to when the thread opened: the "New" line sits after it. */
	let openedAt = $state<number | null>(null);
	let text = $state('');
	let problem = $state('');
	let list = $state<HTMLDivElement>();
	let field = $state<HTMLTextAreaElement>();
	let ws: WebSocket | null = null;
	let poll: ReturnType<typeof setInterval> | undefined;
	let seenRev = -1;
	let nextKey = 1;

	const left = $derived(MAX_BODY - [...text].length);
	const placed = $derived(
		place(messages, openedAt ?? Number.MAX_SAFE_INTEGER, new Date().toISOString())
	);
	const clock = (iso: string) =>
		new Date(iso)
			.toLocaleTimeString('en-US', {
				timeZone: 'America/New_York',
				hour: 'numeric',
				minute: '2-digit'
			})
			.toLowerCase();
	const full = (iso: string) =>
		new Date(iso).toLocaleString('en-US', {
			timeZone: 'America/New_York',
			weekday: 'long',
			month: 'long',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		});

	const toEnd = (smooth = false) =>
		queueMicrotask(() =>
			list?.scrollTo({ top: list.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
		);

	async function load(first = false) {
		try {
			const res = await fetch(url, { headers: { accept: 'application/json' } });
			if (res.status === 404) {
				gone = true;
				return;
			}
			if (!res.ok) return;
			const d = (await res.json()) as Reply;
			const near = !list || list.scrollHeight - list.scrollTop - list.clientHeight < 96;
			messages = d.messages;
			mayPost = d.mayPost;
			moderate = d.moderate;
			loaded = true;
			if (first) {
				openedAt = d.readUpTo;
				connect(d.ticket);
			}
			seenRev = d.rev;
			if (first || near) toEnd();
			const last = d.messages.at(-1)?.id;
			if (last) void post({ op: 'read', last });
		} catch {
			// Offline: the next nudge or poll tries again.
		}
	}

	function post(body: Record<string, unknown>) {
		return fetch(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
	}

	function connect(ticket: string | null) {
		const base = page.data.realtimeUrl as string | undefined;
		if (!ticket || !base || ws) return;
		try {
			ws = new WebSocket(`${base.replace(/\/ws$/, '/chat')}?ticket=${encodeURIComponent(ticket)}`);
		} catch {
			return;
		}
		ws.onmessage = (e) => {
			try {
				const m = JSON.parse(String(e.data));
				if (m.type === 'chat' && typeof m.rev === 'number' && m.rev !== seenRev) void load();
			} catch {
				// Not ours.
			}
		};
		ws.onclose = () => (ws = null);
	}

	function stop() {
		ws?.close(1000, 'bye');
		ws = null;
		clearInterval(poll);
		poll = undefined;
	}

	$effect(() => {
		if (!open) {
			untrack(() => {
				stop();
				openedAt = null;
			});
			return;
		}
		untrack(() => {
			void load(true);
			// The socket is a nudge; this covers a dropped one and a phone that slept.
			poll = setInterval(() => document.visibilityState === 'visible' && void load(), POLL_MS);
		});
		return () => untrack(stop);
	});
	onDestroy(stop);

	/** Send `body` as a pending line; on success the real message replaces it. */
	async function deliver(p: Pending) {
		p.failed = false;
		try {
			const res = await post({ op: 'post', body: p.body });
			if (res.ok) {
				await load();
				pending = pending.filter((x) => x.key !== p.key);
				toEnd(true);
				return;
			}
			const why = ((await res.json().catch(() => null)) as { message?: string } | null)?.message;
			// A refusal the person can fix (too long, going quickly) goes back into the field.
			pending = pending.filter((x) => x.key !== p.key);
			problem = why ?? 'That did not send. Try again.';
			if (!text) text = p.body;
		} catch {
			p.failed = true;
			problem = 'That did not send. Check your connection, then try again.';
		}
	}

	function send(e: SubmitEvent | KeyboardEvent) {
		e.preventDefault();
		const body = text.trim();
		if (!body) return;
		problem = '';
		const p = $state<Pending>({ key: nextKey++, body, failed: false });
		pending = [...pending, p];
		text = '';
		toEnd(true);
		void deliver(p);
		field?.focus();
	}

	async function act(op: 'takedown' | 'hide' | 'unhide', mid: number) {
		const res = await post({ op, id: mid });
		if (res.ok) await load();
	}

	// Report to the leaders (step 4): any shown message but the reader's own.
	let reporting = $state<ChatMessage | null>(null);
	let reportOpen = $state(false);
</script>

<Sheet bind:open {title} {subtitle} side="right" size="tall" closeLabel="Close">
	{#if gone}
		<p class="aside">This conversation is not available.</p>
	{:else}
		<p class="aside">{LEADERS_READ_WORDS}</p>
		<div class="scroll" bind:this={list}>
			{#if loaded && !messages.length && !pending.length}
				<div class="empty">
					<span class="badge" aria-hidden="true"><Icon name="chat" size={22} /></span>
					<p class="lead">Start the conversation</p>
					<p>
						Everyone who can see this {kind === 'shoot' ? 'shoot' : 'event'}, and the leaders, can
						read it.
					</p>
					<ul class="ideas">
						{#if kind === 'shoot'}
							<li>Ask who is bringing which lens</li>
							<li>Share the plan for the day</li>
							<li>Say where the pictures will go</li>
						{:else}
							<li>Ask who can cover a place</li>
							<li>Share the run sheet or the plan</li>
							<li>Say what to bring</li>
						{/if}
					</ul>
				</div>
			{/if}
			<ol class="msgs" aria-live="polite" aria-label="Messages">
				{#each placed as p (p.m.id)}
					{@const m = p.m}
					{#if p.day}
						<li class="day" aria-hidden="false"><span>{p.day}</span></li>
					{/if}
					{#if p.isNew}
						<li class="new" in:rise><span>New</span></li>
					{/if}
					<li
						in:rise
						class="msg"
						class:mine={m.mine}
						class:run={!p.startsRun}
						class:end={p.endsRun}
						class:quiet={m.state !== 'shown'}
					>
						{#if !m.mine}
							<span
								class="avatar"
								class:ghost={!p.startsRun}
								data-hue={toneOf(m.who)}
								aria-hidden="true"
							>
								{m.who.slice(0, 1)}
							</span>
						{/if}
						<div class="col">
							{#if p.startsRun && !m.mine}<span class="who">{m.who}</span>{/if}
							<div class="bubble">
								{#if m.state !== 'shown' && !m.record}
									<p class="gone">{STATE_WORDS[m.state]}</p>
								{:else}
									{#if m.record}
										<p class="gone mark">
											{STATE_WORDS[m.state as 'down' | 'hidden']}. Leaders can still read it.
										</p>
									{/if}
									<p class="body">
										{#each segments(m.body) as s, i (i)}{#if s.t === 'link'}<a
													href={s.href}
													target="_blank"
													rel="noopener noreferrer"
												>
													{s.v}
												</a>{:else}{s.v}{/if}{/each}
									</p>
								{/if}
							</div>
							{#if p.endsRun}
								<div class="foot">
									<time datetime={m.at} title={full(m.at)}>{clock(m.at)}</time>
									{#if m.mine && m.state === 'shown'}
										<button type="button" class="link" onclick={() => act('takedown', m.id)}>
											Take down
										</button>
									{/if}
									{#if !m.mine && m.state === 'shown'}
										<button
											type="button"
											class="link"
											aria-label="Report to the leaders"
											onclick={() => {
												reporting = m;
												reportOpen = true;
											}}
										>
											Report
										</button>
									{/if}
									{#if moderate && m.state !== 'down'}
										{#if m.state === 'hidden'}
											<button type="button" class="link" onclick={() => act('unhide', m.id)}>
												Show again
											</button>
										{:else}
											<button type="button" class="link" onclick={() => act('hide', m.id)}>
												Hide
											</button>
										{/if}
									{/if}
								</div>
							{/if}
						</div>
					</li>
				{/each}
				{#each pending as p (p.key)}
					<li in:rise class="msg mine end sending" class:failed={p.failed}>
						<div class="col">
							<div class="bubble"><p class="body">{p.body}</p></div>
							<div class="foot">
								{#if p.failed}
									<span>Not sent</span>
									<button type="button" class="link" onclick={() => deliver(p)}>Try again</button>
									<button
										type="button"
										class="link"
										onclick={() => {
											text = p.body;
											pending = pending.filter((x) => x.key !== p.key);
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
		</div>
	{/if}

	{#snippet footer()}
		{#if !gone && mayPost}
			<form class="composer" onsubmit={send}>
				<label class="visually-hidden" for="chat-{kind}-{id}">Message</label>
				<div class="well">
					<textarea
						id="chat-{kind}-{id}"
						bind:this={field}
						bind:value={text}
						rows="1"
						maxlength={MAX_BODY}
						placeholder="Write a message"
						oninput={(e) => {
							const t = e.currentTarget;
							t.style.height = 'auto';
							t.style.height = `${Math.min(t.scrollHeight, 160)}px`;
						}}
						onkeydown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && send(e)}></textarea>
					<button type="submit" class="send" aria-label="Send" disabled={!text.trim()}>
						<Icon name="arrow-up" size={18} />
					</button>
				</div>
				<div class="under">
					{#if problem}
						<p class="problem" role="alert">{problem}</p>
					{:else}
						<p class="hint">Seen by this {kind}'s people and the leaders</p>
					{/if}
					<span class="count" class:low={left < 100} aria-live="polite">
						{left < 200 ? `${left} left` : ''}
					</span>
				</div>
			</form>
		{:else if !gone && loaded}
			<p class="aside">This conversation is closed. The messages stay here.</p>
		{/if}
	{/snippet}
</Sheet>

<ReportSheet
	bind:open={reportOpen}
	message={reporting}
	send={(mid, reason) => sendReport(post({ op: 'report', id: mid, reason }))}
/>

<style>
	.aside {
		margin: 0 0 var(--s-3);
		padding-bottom: var(--s-3);
		border-bottom: 1px solid var(--sf2); /* raw-ok: a hairline under the safeguarding line */
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.scroll {
		display: flex;
		flex-direction: column;
		min-height: 12rem;
	}
	.empty {
		margin: auto;
		max-width: 22rem;
		padding: var(--s-6) var(--s-2);
		text-align: center;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.empty p {
		margin: 0;
	}
	.badge {
		display: inline-grid;
		place-items: center;
		width: var(--s-10);
		height: var(--s-10);
		margin-bottom: var(--s-3);
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
	}
	.ideas {
		display: grid;
		gap: var(--s-1);
		margin: var(--s-3) 0 0;
		padding: 0;
		list-style: none;
	}
	.ideas li {
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--card);
		box-shadow: var(--ring);
		color: var(--ink);
		text-align: start;
	}
	.empty .lead {
		margin-bottom: var(--s-1);
		color: var(--ink);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
	.msgs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	/* The day: a small pill on a hairline, as in a room. */
	.day {
		position: relative;
		display: flex;
		justify-content: center;
		margin: var(--s-4) 0 var(--s-2);
	}
	.day::before {
		content: '';
		position: absolute;
		inset-inline: 0;
		top: 50%;
		height: 1px; /* raw-ok: a hairline */
		background: var(--ln);
	}
	.day span {
		position: relative;
		padding: var(--s-h) var(--s-3);
		border-radius: var(--r-pill);
		background: var(--card);
		box-shadow: var(--ring);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
	}
	/* New: an accent hairline ending in a small "New" tag. */
	.new {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: var(--s-3) 0 var(--s-2);
		color: var(--acc);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.new::before {
		content: '';
		flex: 1;
		height: 1px; /* raw-ok: a hairline */
		background: var(--acc);
	}
	.msg {
		display: flex;
		align-items: flex-end;
		gap: var(--s-2);
		max-width: 100%;
		margin-top: var(--s-2);
	}
	.msg.run {
		margin-top: 0;
	}
	.msg.mine {
		justify-content: flex-end;
	}
	.avatar {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--hue);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		line-height: var(--lh-none);
		text-transform: uppercase;
		/* Sits on the last line of a run, beside the bubble's foot. */
		align-self: flex-end;
		margin-bottom: var(--s-5);
	}
	.msg:not(.end) .avatar,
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
		padding-inline-start: var(--s-1);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.bubble {
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-lg);
		background: var(--sf2);
		color: var(--ink);
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.mine .bubble {
		background: var(--btn);
		color: var(--btnink);
	}
	.mine .body a {
		color: inherit;
	}
	/* Runs tuck their corners together on the side the name sits. */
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
	.body {
		margin: 0;
		font-size: var(--t-base);
		line-height: var(--lh-body);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.body a {
		color: var(--acc);
		text-underline-offset: 0.15em; /* raw-ok: underline gap, a type detail */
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
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		align-items: center;
		padding: 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	/* Small text actions stay reachable by thumb: the tap area is the full 44px row. */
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
	.link:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
		border-radius: var(--r-xs);
	}
	.composer {
		display: grid;
		gap: var(--s-1);
		width: 100%;
	}
	.well {
		display: flex;
		align-items: flex-end;
		gap: var(--s-2);
		padding: var(--s-1) var(--s-1) var(--s-1) var(--s-3);
		background: var(--card);
		border-radius: var(--r-lg);
		box-shadow: var(--ring-firm), var(--e-1);
		transition: box-shadow var(--dur-1) var(--ease-out);
	}
	.well:focus-within {
		box-shadow:
			inset 0 0 0 var(--ring-w-2) var(--acc),
			var(--e-1);
	}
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
			transform var(--dur-1) var(--ease-spring);
	}
	.send:active:not(:disabled) {
		transform: scale(0.94);
	}
	.send:disabled {
		background: var(--sf2);
		color: var(--ink2);
		cursor: default;
	}
	.send:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
	}
	@media (pointer: coarse) {
		.send {
			width: var(--tap);
			height: var(--tap);
		}
	}
	textarea {
		flex: 1;
		min-width: 0;
		min-height: calc(var(--input-h) - var(--s-2));
		max-height: 10rem;
		box-sizing: border-box;
		padding: var(--s-2) 0 0;
		resize: none;
		border: 0;
		outline: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		line-height: var(--lh-body);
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
	@media (prefers-reduced-motion: reduce) {
		.bubble,
		.well,
		.send {
			transition: none;
		}
		.send:active:not(:disabled) {
			transform: none;
		}
	}
</style>
