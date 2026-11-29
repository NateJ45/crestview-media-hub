<script lang="ts">
	// "Ask the hub" on the results page: a question, a few sentences, a numbered link under
	// each. Off by default, and it says so. It never stands above a help card: for a symptom
	// the results (card first) come first and this sits below them.
	import type { AskAnswer } from '#lib/server/search/ai/ask.js';
	import { rise } from '#lib/motion.js';
	import Button from '../ui/Button.svelte';
	import Card from '../ui/Card.svelte';
	import Field from '../ui/Field.svelte';
	import { landing } from './landing.js';

	let {
		on,
		canTurnOn = false,
		start = ''
	}: { on: boolean; canTurnOn?: boolean; start?: string } = $props();

	let question = $state('');
	let busy = $state(false);
	let answer = $state<AskAnswer | null>(null);
	let failed = $state(false);

	$effect(() => {
		question = start;
		answer = null;
		failed = false;
	});

	async function ask(e: SubmitEvent) {
		e.preventDefault();
		if (busy || question.trim().length < 3) return;
		busy = true;
		failed = false;
		try {
			const res = await fetch('/search.json/ask', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ q: question })
			});
			if (!res.ok) throw new Error('no answer');
			answer = (await res.json()) as AskAnswer;
		} catch {
			answer = null;
			failed = true;
		}
		busy = false;
	}
</script>

<Card title="Ask the hub" sem="searches" level={2}>
	{#if !on}
		<p><strong>Not switched on.</strong> Search above still finds everything.</p>
		{#if canTurnOn}
			<p>It can be turned on under <a href="/admin/setup#search">Setup, Search</a>.</p>
		{/if}
	{:else}
		<form onsubmit={ask} class="ask">
			<Field label="Your question" id="ask-q" name="q" bind:value={question} maxlength={300} />
			<Button type="submit" icon="search" {busy}>Ask</Button>
		</form>
		<div aria-live="polite">
			{#if failed}
				<p>The answer service did not reply. The search results still work.</p>
			{:else if answer}
				<div in:rise>
					{#if answer.helpCard}
						<p>
							<strong>Something wrong right now?</strong> Use the help card in the results first.
						</p>
					{/if}
					{#if answer.found}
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
												onclick={() => landing.expect()}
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
								<li value={s.n}>
									<a href={s.href} onclick={() => landing.expect()}>{s.title}</a>
								</li>
							{/each}
						</ol>
						<p class="small">Written by a computer from those pages. Check them if it matters.</p>
					{:else}
						<p><strong>{answer.message}</strong></p>
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</Card>

<style>
	.ask {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3);
	}
	.ask > :global(:first-child) {
		flex: 1;
		min-width: 12rem;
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
		margin: var(--s-2) 0;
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
