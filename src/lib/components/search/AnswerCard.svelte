<script lang="ts">
	// "Ask the hub" as part of the search, not a second box: a direct answer first, then short
	// sections, bullets and steps with key terms in bold, drawn as Svelte elements (never
	// `{@html}`). Anything about the church rests on pages the person may already open (a
	// numbered link on the line); a general explanation may rest on a web page (a linked chip with
	// the site's name) or carry the mark "General knowledge". `auto` asks at once (a question, or
	// nothing found); otherwise one press does. `delay` waits for typing to pause (the palette).
	// Never above a help card: the pages place it below for a symptom. The lines stream in one at
	// a time (each checked on the server before it is sent); steps can be ticked, the answer
	// shared, asked about further (six follow-ups, memory only, or one of the suggested next
	// questions) and marked "Did this help?" (words and counts only). docs/SEARCH.md "Answer first".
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
	import { blocksOf, inlineParts, type WebRef } from '#lib/search/answer-text.js';
	import type { AskLine } from '#lib/server/search/ai/ask.js';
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

	/** Follow-ups after the first question (the server refuses a seventh, MAX_FOLLOW_UPS). */
	const FOLLOW_UPS = 6;

	interface Turn {
		q: string;
		sentences: StreamedSentence[];
		answer: AskResult | null;
		failed: boolean;
		busy: boolean;
		ticked: string[];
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
			// Nothing in the guides answers it, or only the web or general knowledge did: a guide
			// gap, counted as words only.
			if (got.unanswered || got.outside) sendVote(question, 'none');
		} catch {
			if (mine !== run) return;
			t.failed = true;
		}
		t.busy = false;
	}

	function askMore(e: SubmitEvent) {
		e.preventDefault();
		return askNext(follow);
	}

	/** A follow-up, typed or picked from the suggested ones. */
	async function askNext(text: string) {
		const question = text.trim();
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

	/** The web pages a turn cites, in the order they were first cited. */
	const webOf = (t: Turn): WebRef[] =>
		t.answer?.found ? (t.answer.web ?? []) : t.sentences.flatMap((s) => s.webCite);

	/** The lines shown so far (streaming), or the whole kept answer. */
	const linesOf = (t: Turn): AskLine[] => (t.answer?.found ? t.answer.sentences : t.sentences);

	/** Suggested next questions, from the last turn only and only once it is finished. */
	const suggested = $derived.by(() => {
		const last = turns.at(-1);
		return last && !last.busy && last.answer?.found ? (last.answer.follow ?? []) : [];
	});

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
	const hasGuides = (t: Turn) => citesOf(t).length > 0;

	function vote(t: Turn, v: 'up' | 'down') {
		t.vote = v;
		sendVote(t.q, v, guideOf(t));
	}

	function tell(t: Turn) {
		t.vote = 'told';
		sendVote(t.q, 'tell', guideOf(t));
	}

	function tick(t: Turn, key: string) {
		t.ticked = t.ticked.includes(key) ? t.ticked.filter((n) => n !== key) : [...t.ticked, key];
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
	const fromWeb = sem('answer-web');
	const general = sem('answer-general');
	const next = sem('answer-next');
</script>

{#snippet bits(text: string)}
	{#each inlineParts(text) as part, i (i)}
		{#if part.bold}<strong>{part.text}</strong>{:else}{part.text}{/if}
	{/each}
{/snippet}

{#snippet marks(s: AskLine, t: Turn)}
	{#each s.sources as n (n)}
		{@const src = citesOf(t).find((x) => x.n === n)}
		{#if src}
			<a class="cite" href={src.href} onclick={linkFollowed} aria-label="Source {n}: {src.title}">
				{n}
			</a>
		{/if}
	{/each}
	{#each s.web ?? [] as n (n)}
		{@const page = webOf(t).find((x) => x.n === n)}
		{#if page}
			<a
				class="chip web"
				href={page.url}
				target="_blank"
				rel="noopener noreferrer"
				aria-label="{fromWeb.label}: {page.title}, {page.site} (opens in a new tab)"
			>
				<Icon name={fromWeb.icon} size={12} />
				<span>{page.site}</span>
			</a>
		{/if}
	{/each}
	{#if s.general}
		<span class="chip general"><Icon name={general.icon} size={12} />{general.label}</span>
	{/if}
{/snippet}

{#snippet said(t: Turn, ti: number)}
	{@const lines = linesOf(t)}
	{#each blocksOf(lines) as block, bi (bi)}
		{#if block.type === 'h'}
			<h3 class="sec" in:settle>{block.lines[0].text}</h3>
		{:else if block.type === 'p'}
			<p class="said" in:settle>
				{@render bits(block.lines[0].text)}
				{@render marks(block.lines[0], t)}
			</p>
		{:else if block.type === 'ul'}
			<ul class="bullets">
				{#each block.lines as s, i (i)}
					<li in:settle><span class="line">{@render bits(s.text)} {@render marks(s, t)}</span></li>
				{/each}
			</ul>
		{:else}
			<ol class="steps" aria-label="Steps">
				{#each block.lines as s, i (i)}
					{@const key = `${bi}.${i}`}
					{@const done = t.ticked.includes(key)}
					<li class:done in:settle>
						<button
							type="button"
							class="tick"
							aria-pressed={done}
							aria-label="Step {i + 1} done"
							onclick={() => tick(t, key)}
						>
							{#if done}<Icon name="check" size={16} stroke={2.6} />{:else}{i + 1}{/if}
						</button>
						<span class="line">{@render bits(s.text)} {@render marks(s, t)}</span>
					</li>
				{/each}
			</ol>
		{/if}
	{/each}
	{#if t.busy && !lines.length}
		<p class="wait">{ti === 0 ? `Reading the guides for "${t.q}"...` : 'Working on it...'}</p>
	{:else if t.busy}
		<p class="wait small" aria-hidden="true">Still writing...</p>
	{/if}
	{#if !t.busy && t.answer?.found}
		{@const from = provenance(t)}
		{#if hasGuides(t)}
			<details class="sources">
				<summary>{from ? 'Show the sources' : 'Sources'}</summary>
				<ol>
					{#each citesOf(t) as s (s.n)}
						<li value={s.n}><a href={s.href} onclick={linkFollowed}>{s.title}</a></li>
					{/each}
				</ol>
			</details>
		{/if}
		{#if webOf(t).length}
			<div class="webs">
				<p class="ask">{fromWeb.label}</p>
				<ul>
					{#each webOf(t) as w (w.n)}
						<li>
							<a href={w.url} target="_blank" rel="noopener noreferrer">
								<span class="t">{w.title}</span>
								<span class="s">{w.site}</span>
								<span class="visually-hidden">(opens in a new tab)</span>
							</a>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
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
					{#if suggested.length}
						<div class="next" role="group" aria-label={next.label}>
							<p class="ask">{next.label}</p>
							<ul>
								{#each suggested as question (question)}
									<li>
										<button type="button" class="pick" onclick={() => askNext(question)}>
											<Icon name={next.icon} size={14} />
											<span>{question}</span>
										</button>
									</li>
								{/each}
							</ul>
						</div>
					{/if}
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
				<p class="small">
					Written by a computer from the guides and the web. Check them if it matters.
				</p>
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
	.sec {
		margin: var(--s-2) 0 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	strong {
		font-weight: var(--w-bold);
	}
	.bullets {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		margin: 0;
		padding-left: var(--s-5);
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		max-width: 12rem;
		min-height: 1.5rem;
		margin-left: var(--s-h);
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		text-decoration: none;
		vertical-align: baseline;
		white-space: nowrap;
	}
	.chip span {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.chip.general {
		background: var(--sf2);
		color: var(--ink2);
	}
	.webs,
	.next {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.webs ul,
	.next ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.webs a {
		display: flex;
		flex-direction: column;
		min-height: var(--btn-h);
		max-width: 16rem;
		padding: var(--s-1) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		text-decoration: none;
	}
	.webs a:hover {
		border-color: var(--acc);
	}
	.webs .t {
		overflow: hidden;
		font-size: var(--t-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.webs .s {
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.pick {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		max-width: 100%;
		padding: var(--s-1) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-1),
			color var(--dur-1),
			transform var(--dur-1);
	}
	.pick:hover {
		border-color: var(--acc);
		color: var(--acc);
	}
	.pick:active {
		transform: scale(0.97);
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
		.tick,
		.pick {
			transition: none;
		}
	}
</style>
