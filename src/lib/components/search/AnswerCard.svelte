<script lang="ts">
	// "Ask the hub" as part of the search, not a second box: a few sentences built only from
	// pages the person may already open, a numbered source on every sentence. `auto` asks at
	// once (a question, or nothing found); otherwise one press does. `delay` waits for typing to
	// pause (the palette). Never above a help card: the pages place it below for a symptom.
	// The words stream in a sentence at a time (each checked on the server before it is sent);
	// steps can be ticked, the answer shared, asked about further (two follow-ups, memory only)
	// and marked "Did this help?" (words and counts only). docs/SEARCH.md "Answer first".
	import { fade, type TransitionConfig } from 'svelte/transition';
	import { DUR, prefersReducedMotion, rise } from '#lib/motion.js';
	import { sem } from '#lib/semantics.js';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import {
		answerWords,
		askFollowUp,
		askOnce,
		type AskResult,
		type StreamedSentence
	} from './ask-cache.js';
	import { sendVote } from './answer-feedback.js';
	import { landing } from './landing.js';

	let {
		q,
		auto = false,
		delay = 0,
		compact = false,
		results = false,
		onfollow
	}: {
		q: string;
		auto?: boolean;
		delay?: number;
		compact?: boolean;
		/** Results are on screen: a missing answer is a quiet line, not a card at the top. */
		results?: boolean;
		/** A source link was followed (the palette closes and counts the find). */
		onfollow?: () => void;
	} = $props();

	/** Follow-ups after the first question (the server refuses a third). */
	const FOLLOW_UPS = 2;

	interface Turn {
		q: string;
		sentences: StreamedSentence[];
		answer: AskResult | null;
		failed: boolean;
		busy: boolean;
		ticked: number[];
		vote: 'up' | 'down' | 'told' | null;
	}

	const uid = $props.id();
	let turns = $state<Turn[]>([]);
	let asked = $state('');
	let follow = $state('');
	let shared = $state('');
	let run = 0;

	const blank = (question: string): Turn => ({
		q: question,
		sentences: [],
		answer: null,
		failed: false,
		busy: true,
		ticked: [],
		vote: null
	});

	async function ask(question: string) {
		if (question.trim().length < 3) return;
		const mine = ++run;
		asked = question;
		turns = [blank(question)];
		const t = turns[0];
		try {
			const got = await askOnce(question, (s) => {
				if (mine === run) t.sentences.push(s);
			});
			if (mine !== run) return;
			t.answer = got;
			// Nothing in the hub answers it: a guide gap, counted as words only.
			if (got.unanswered) sendVote(question, 'none');
		} catch {
			if (mine !== run) return;
			t.failed = true;
		}
		t.busy = false;
	}

	async function askMore(e: SubmitEvent) {
		e.preventDefault();
		const question = follow.trim();
		if (question.length < 3 || busy || turns.length > FOLLOW_UPS) return;
		const mine = run;
		const thread = turns
			.filter((x) => x.answer)
			.map((x) => ({ q: x.q, a: x.answer?.found ? answerWords(x.answer) : '' }));
		follow = '';
		turns.push(blank(question));
		const t = turns[turns.length - 1];
		try {
			const got = await askFollowUp(question, thread, (s) => {
				if (mine === run) t.sentences.push(s);
			});
			if (mine !== run) return;
			t.answer = got;
		} catch {
			if (mine !== run) return;
			t.failed = true;
		}
		t.busy = false;
	}

	$effect(() => {
		const question = q;
		run++;
		turns = [];
		asked = '';
		follow = '';
		shared = '';
		if (!auto) return;
		const t = setTimeout(() => ask(question), delay);
		return () => clearTimeout(t);
	});

	const first = $derived(turns[0]);
	const busy = $derived(turns.some((t) => t.busy));
	// Nothing to say: no card chrome and no heading, so the results lead.
	const quiet = $derived(
		results &&
			turns.length === 1 &&
			!!first &&
			!first.busy &&
			(first.failed || (!!first.answer && !first.answer.found))
	);

	/** The sources a turn cites, in number order, as they arrive. */
	const citesOf = (t: Turn) =>
		t.answer?.found
			? t.answer.sources
			: t.sentences.flatMap((s) => s.cite).sort((a, b) => a.n - b.n);

	/** "From 2 guides": the distinct pages behind an answer. */
	function provenance(t: Turn) {
		const pages = new Set(citesOf(t).map((s) => s.href.split('#')[0]));
		if (!pages.size) return '';
		const guides = [...pages].every((p) => p.startsWith('/wiki/'));
		const word = guides ? 'guide' : 'page';
		return `From ${pages.size} ${word}${pages.size === 1 ? '' : 's'}`;
	}

	// The head says where the answer came from once it is known ("Answer from 3 guides").
	const headWord = $derived.by(() => {
		const from = first && !first.busy && first.answer?.found ? provenance(first) : '';
		return from ? `Answer ${from.charAt(0).toLowerCase()}${from.slice(1)}` : 'Answer';
	});

	const guideOf = (t: Turn) => citesOf(t)[0]?.href;

	function vote(t: Turn, v: 'up' | 'down') {
		t.vote = v;
		sendVote(t.q, v, guideOf(t));
	}

	function tell(t: Turn) {
		t.vote = 'told';
		sendVote(t.q, 'tell', guideOf(t));
	}

	function tick(t: Turn, i: number) {
		t.ticked = t.ticked.includes(i) ? t.ticked.filter((n) => n !== i) : [...t.ticked, i];
	}

	async function share() {
		const url = `${location.origin}/search?q=${encodeURIComponent(asked)}`;
		try {
			if (navigator.share) {
				await navigator.share({ title: asked, text: `"${asked}" on the team hub`, url });
				shared = 'Sent.';
				return;
			}
			await navigator.clipboard.writeText(url);
			shared = 'Link copied. Paste it in a message.';
		} catch (e) {
			// Closing the share sheet is not a failure; anything else falls back to copying.
			if ((e as Error)?.name === 'AbortError') return;
			try {
				await navigator.clipboard.writeText(url);
				shared = 'Link copied. Paste it in a message.';
			} catch {
				shared = 'Could not copy. The link is the address of this search.';
			}
		}
	}

	const savedDay = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

	/** A sentence settles in: a short rise, only a fade under reduced motion. */
	function settle(node: Element): TransitionConfig {
		return prefersReducedMotion()
			? fade(node, { duration: DUR.press })
			: rise(node, { duration: DUR.move, y: 6 });
	}

	function linkFollowed() {
		landing.expect();
		onfollow?.();
	}

	// The follow-up field lives inside the palette's result list: its arrow and Enter keys
	// belong to the field, not to the list.
	const keepKeys = (e: KeyboardEvent) => {
		if (e.key !== 'Escape') e.stopPropagation();
	};

	const yes = sem('answer-yes');
	const no = sem('answer-no');
</script>

{#snippet cites(s: { sources: number[] }, t: Turn)}
	{#each s.sources as n (n)}
		{@const src = citesOf(t).find((x) => x.n === n)}
		{#if src}
			<a class="cite" href={src.href} onclick={linkFollowed} aria-label="Source {n}: {src.title}">
				{n}
			</a>
		{/if}
	{/each}
{/snippet}

{#snippet said(t: Turn, ti: number)}
	{@const lines = t.answer?.found ? t.answer.sentences : t.sentences}
	{#if lines.length > 1}
		<ol class="steps" aria-label="Steps">
			{#each lines as s, i (i)}
				{@const done = t.ticked.includes(i)}
				<li class:done in:settle>
					<button
						type="button"
						class="tick"
						aria-pressed={done}
						aria-label="Step {i + 1} done"
						onclick={() => tick(t, i)}
					>
						{#if done}<Icon name="check" size={16} stroke={2.6} />{:else}{i + 1}{/if}
					</button>
					<span class="line">{s.text} {@render cites(s, t)}</span>
				</li>
			{/each}
		</ol>
	{:else if lines.length}
		<p class="said" in:settle>{lines[0].text} {@render cites(lines[0], t)}</p>
	{/if}
	{#if t.busy && !lines.length}
		<p class="wait">{ti === 0 ? `Reading the guides for "${t.q}"...` : 'Reading the guides...'}</p>
	{:else if t.busy}
		<p class="wait small" aria-hidden="true">Still writing...</p>
	{/if}
	{#if !t.busy && t.answer?.found}
		{@const from = provenance(t)}
		<details class="sources">
			<summary>{from ? 'Show the sources' : 'Sources'}</summary>
			<ol>
				{#each citesOf(t) as s (s.n)}
					<li value={s.n}><a href={s.href} onclick={linkFollowed}>{s.title}</a></li>
				{/each}
			</ol>
		</details>
		<div class="helped" role="group" aria-label="Did this help?">
			{#if t.vote === 'up'}
				<p class="thanks" in:settle>Thanks. Glad it helped.</p>
			{:else if t.vote === 'down'}
				<p class="thanks" in:settle>Thanks for saying.</p>
				<Button
					size="sm"
					variant="secondary"
					icon={sem('answer-tell').icon}
					onclick={() => tell(t)}
				>
					Tell the leaders
				</Button>
			{:else if t.vote === 'told'}
				<p class="thanks" in:settle>Thanks. The leaders will see this question.</p>
			{:else}
				<span class="ask">Did this help?</span>
				<Button size="sm" variant="quiet" icon={yes.icon} onclick={() => vote(t, 'up')}>Yes</Button>
				<Button size="sm" variant="quiet" icon={no.icon} onclick={() => vote(t, 'down')}>
					Not really
				</Button>
			{/if}
		</div>
	{:else if !t.busy && t.failed}
		<p>The answer service did not reply. The search results still work.</p>
	{:else if !t.busy && t.answer?.unanswered}
		<p>Nothing in the guides answers that yet. The closest pages are here too.</p>
		{#if t.vote === 'told'}
			<p class="thanks" in:settle>Thanks. The leaders will see this question.</p>
		{:else}
			<div class="helped">
				<Button
					size="sm"
					variant="secondary"
					icon={sem('answer-tell').icon}
					onclick={() => tell(t)}
				>
					Tell the leaders
				</Button>
			</div>
		{/if}
	{:else if !t.busy && t.answer}
		<p>{t.answer.message}</p>
	{/if}
{/snippet}

<section class="answer" class:compact class:quiet aria-labelledby={uid} aria-busy={busy}>
	<div class="top">
		<h2 id={uid} class="head" class:visually-hidden={quiet}>
			<Icon name={sem('answer').icon} size={18} />
			<span>{headWord}</span>
		</h2>
		{#if first?.answer?.found && !first.busy && !compact}
			<Button size="sm" variant="quiet" icon={sem('answer-share').icon} onclick={share}>
				Send to a teammate
			</Button>
		{/if}
	</div>
	<div aria-live="polite">
		{#if quiet}
			<p class="wait">No short answer for this one, so the closest pages are below.</p>
		{:else if first}
			{#if first.answer?.savedAt}
				<p class="saved">
					<Icon name={sem('answer-saved').icon} size={16} />
					{#if first.answer.recalled}
						Saved on this device on {savedDay(first.answer.savedAt)}. Search again for a fresh
						answer.
					{:else}
						Saved on this device on {savedDay(first.answer.savedAt)}. You are offline, so check it
						is still right.
					{/if}
				</p>
			{/if}
			{#each turns as t, ti (ti)}
				<div class="turn" class:more={ti > 0}>
					{#if ti > 0}<p class="you"><span class="visually-hidden">You asked:</span>{t.q}</p>{/if}
					{@render said(t, ti)}
				</div>
			{/each}
			{#if shared}<p class="thanks">{shared}</p>{/if}
			{#if !busy && first.answer?.found && !first.answer.savedAt}
				{#if turns.length <= FOLLOW_UPS}
					<form class="follow" onsubmit={askMore}>
						<label for="{uid}-more">{sem('answer-follow').label}</label>
						<div class="field">
							<input
								id="{uid}-more"
								type="text"
								autocomplete="off"
								maxlength="300"
								placeholder="And then what?"
								bind:value={follow}
								onkeydown={keepKeys}
							/>
							<Button
								type="submit"
								size="sm"
								variant="secondary"
								icon={sem('answer-follow').icon}
								disabled={follow.trim().length < 3}
							>
								Ask
							</Button>
						</div>
					</form>
				{:else}
					<p class="small">For something new, start a new search.</p>
				{/if}
			{/if}
			{#if !busy && first.answer?.found}
				<p class="small">Written by a computer from those pages. Check them if it matters.</p>
			{/if}
		{:else if !auto}
			<Button variant="secondary" icon="search" onclick={() => ask(q)}>
				Get an answer from the guides
			</Button>
		{/if}
	</div>
</section>

<style>
	.answer {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding: var(--s-4);
		border-radius: var(--r-lg);
		border: 1px solid var(--ln);
		border-left: 4px solid var(--acc);
		background: var(--sf);
	}
	.answer.compact {
		margin: var(--s-2) var(--s-3);
		padding: var(--s-3);
	}
	.answer.quiet {
		padding-block: 0;
		border: 0;
		background: none;
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		flex-wrap: wrap;
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--acc);
	}
	[aria-live] {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	p {
		margin: 0;
	}
	.wait {
		color: var(--ink2);
	}
	.turn {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.turn.more {
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.you {
		font-weight: var(--w-bold);
	}
	.cite {
		display: inline-grid;
		place-items: center;
		min-width: 1.5rem;
		min-height: 1.5rem;
		margin-left: var(--s-h);
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		text-decoration: none;
		vertical-align: baseline;
	}
	.steps {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.steps li {
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: start;
		gap: var(--s-3);
	}
	.tick {
		display: grid;
		place-items: center;
		width: var(--btn-h);
		height: var(--btn-h);
		margin-top: calc(var(--s-1h) * -1);
		border: 1px solid var(--ln);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		cursor: pointer;
		transition:
			background var(--dur-1),
			color var(--dur-1),
			border-color var(--dur-1),
			transform var(--dur-1);
	}
	.tick:hover {
		border-color: var(--acc);
		color: var(--acc);
	}
	.tick:active {
		transform: scale(0.94);
	}
	.tick[aria-pressed='true'] {
		border-color: var(--acc);
		background: var(--acc);
		color: var(--sf);
	}
	.done .line {
		color: var(--ink2);
	}
	.sources summary {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		color: var(--ink2);
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.sources ol {
		margin: 0;
		padding-left: var(--s-6);
	}
	.sources a {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
	}
	.helped {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
	}
	.ask,
	.thanks,
	.small,
	.saved {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.saved {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.follow {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		padding-top: var(--s-2);
	}
	.follow label {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.field {
		display: flex;
		gap: var(--s-2);
	}
	.field input {
		flex: 1;
		min-width: 0;
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
	}
	.field input:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: 1px;
	}
	@media (prefers-reduced-motion: reduce) {
		.tick {
			transition: none;
		}
	}
</style>
