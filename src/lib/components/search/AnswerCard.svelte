<script lang="ts">
	// "Ask the hub" as part of the search, not a second box: a few sentences built only from
	// pages the person may already open, a numbered source on every sentence. `auto` asks at
	// once (a question, or nothing found); otherwise one press does. `delay` waits for typing to
	// pause (the palette). Never above a help card: the pages place it below for a symptom.
	// docs/SEARCH.md "Answer first".
	import type { AskAnswer } from '#lib/server/search/ai/ask.js';
	import { rise } from '#lib/motion.js';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import { askOnce } from './ask-cache.js';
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

	const uid = $props.id();
	let busy = $state(false);
	let answer = $state<AskAnswer | null>(null);
	let failed = $state(false);
	let asked = $state('');

	async function ask(question: string) {
		if (question.trim().length < 3) return;
		asked = question;
		busy = true;
		failed = false;
		answer = null;
		try {
			const got = await askOnce(question);
			if (asked !== question) return;
			answer = got;
		} catch {
			if (asked !== question) return;
			failed = true;
		}
		busy = false;
	}

	$effect(() => {
		const question = q;
		answer = null;
		failed = false;
		busy = false;
		asked = '';
		if (!auto) return;
		const t = setTimeout(() => ask(question), delay);
		return () => clearTimeout(t);
	});

	// Nothing to say: no card chrome and no heading, so the results lead.
	const quiet = $derived(results && (failed || (!!answer && !answer.found)));

	function follow() {
		landing.expect();
		onfollow?.();
	}
</script>

<section class="answer" class:compact class:quiet aria-labelledby={uid}>
	<h2 id={uid} class="head" class:visually-hidden={quiet}>
		<Icon name="search" size={18} />
		<span>Answer</span>
	</h2>
	<div aria-live="polite">
		{#if quiet}
			<p class="wait">No short answer for this one. The closest pages are below.</p>
		{:else if failed}
			<p>The answer service did not reply. The search results still work.</p>
		{:else if busy}
			<p class="wait">Reading the guides for "{asked}"...</p>
		{:else if answer?.found}
			<div in:rise>
				<p class="said">
					{#each answer.sentences as s, i (i)}
						<span>
							{s.text}
							{#each s.sources as n (n)}
								{@const src = answer.sources.find((x) => x.n === n)}
								{#if src}
									<a
										class="cite"
										href={src.href}
										onclick={follow}
										aria-label="Source {n}: {src.title}"
									>
										{n}
									</a>
								{/if}
							{/each}
						</span>
					{/each}
				</p>
				<ol class="sources">
					{#each answer.sources as s (s.n)}
						<li value={s.n}><a href={s.href} onclick={follow}>{s.title}</a></li>
					{/each}
				</ol>
				<p class="small">Written by a computer from those pages. Check them if it matters.</p>
			</div>
		{:else if answer}
			<p>{answer.message}</p>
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
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--acc);
	}
	p {
		margin: 0;
	}
	.wait {
		color: var(--ink2);
	}
	.said span {
		margin-right: var(--s-1);
	}
	.cite {
		display: inline-grid;
		place-items: center;
		min-width: 1.5rem;
		min-height: 1.5rem;
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
		font-size: var(--t-xs);
		font-weight: 700;
		text-decoration: none;
	}
	.sources {
		margin: var(--s-2) 0 0;
		padding-left: 1.5rem;
	}
	.sources a {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
	}
	.small {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
