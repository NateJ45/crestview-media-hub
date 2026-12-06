<script lang="ts">
	// The week bar over the board, one steady strip (a content planner's "Today < >" row): the
	// week stepper and the week in words on the left, the board's view switch on the right
	// (`end`), and under them one quiet line: posted yes or not yet (never red) and the week's
	// mix as "Sermon quote 1/1" items, a tick for a kind that is met and an open ring for one
	// that is not, always beside its words.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import { Button, IconButton, StatusMark } from '#lib/components/ui/index.js';
	import type { postedLine } from '#lib/social.js';

	let {
		prev,
		next,
		isThisWeek,
		weekWords,
		line,
		mix,
		account = 'main',
		end
	}: {
		prev: string;
		next: string;
		isThisWeek: boolean;
		weekWords: string;
		line: ReturnType<typeof postedLine>;
		mix: { key: string; label: string; usual?: number | null; planned: number }[];
		/** The youth board keeps its own tab while you change week; it has no mix line. */
		account?: 'main' | 'youth';
		/** The view switch, drawn at the bar's right end. */
		end?: Snippet;
	} = $props();
	const q = $derived(account === 'youth' ? '&account=youth' : '');
	const home = $derived(account === 'youth' ? '/my/social?account=youth' : '/my/social');
	const met = $derived(mix.filter((m) => m.usual && m.planned >= m.usual).length);
	const wanted = $derived(mix.filter((m) => m.usual).length);
</script>

<div class="wbar" data-tour="social-glance">
	<div class="row">
		<nav class="step" aria-label="Weeks">
			<IconButton href="/my/social?week={prev}{q}" icon="arrow-left" label="Last week" />
			<IconButton href="/my/social?week={next}{q}" icon="arrow-right" label="Next week" />
			<h2 class="wk">
				<span class="lead">{isThisWeek ? 'This week' : 'Week of'}</span>
				{weekWords}
			</h2>
			{#if !isThisWeek}
				<Button href={home} variant="secondary" size="sm">Back to this week</Button>
			{/if}
		</nav>
		{#if end}<div class="end">{@render end()}</div>{/if}
	</div>
	<section class="glance" aria-label="This week at a glance">
		<span class="posted"><StatusMark tone={line.tone}>{line.words}</StatusMark></span>
		{#if mix.length}
			<span class="sep" aria-hidden="true"></span>
			<span class="mixhead">Mix {met} of {wanted}</span>
			<ul class="mix" aria-label="This week's mix">
				{#each mix as m (m.key)}
					{@const ok = !!m.usual && m.planned >= m.usual}
					<li class:ok>
						<span class="dot" aria-hidden="true">
							{#if ok}<Icon name="check" size={12} stroke={3} />{/if}
						</span>
						{m.label}
						<span class="n">{m.usual ? `${m.planned}/${m.usual}` : m.planned}</span>
						{#if ok}<span class="visually-hidden">, enough planned</span>{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

<style>
	.wbar {
		display: grid;
		/* Without this the one-line mix below widens the whole page on a phone. */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-2);
		margin-bottom: var(--s-4);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
	}
	.step {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		min-width: 0;
	}
	.wk {
		margin: 0 0 0 var(--s-1);
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.lead {
		color: var(--ink2);
		font-weight: var(--w-semi);
	}
	.end {
		margin-inline-start: auto;
	}
	.glance {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.posted {
		font-weight: var(--w-semi);
	}
	.sep {
		width: 1px;
		height: var(--s-4);
		background: var(--ln);
	}
	.mixhead {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.mix {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.mix li {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		white-space: nowrap;
	}
	.dot {
		display: inline-grid;
		place-items: center;
		width: var(--s-4);
		height: var(--s-4);
		border: 1px solid var(--ink3);
		border-radius: var(--r-pill);
	}
	.ok .dot {
		border-color: var(--ok);
		background: var(--ok);
		color: var(--card);
	}
	.n {
		color: var(--ink);
		font-variant-numeric: tabular-nums;
		font-weight: var(--w-semi);
	}
	@media (max-width: 719.98px) {
		.sep,
		.lead {
			display: none;
		}
		.wk {
			font-size: var(--t-md);
		}
		.step {
			flex-wrap: nowrap;
		}
		.end {
			flex-basis: 100%;
		}
		.posted {
			flex-basis: 100%;
		}
		/* The mix is one line that scrolls sideways on a phone, never three wrapped rows. */
		.glance {
			flex-wrap: wrap;
		}
		.mix {
			/* Keeps the hidden words in each item inside the scrolling line. */
			position: relative;
			flex-wrap: nowrap;
			flex: 1 1 0;
			min-width: 0;
			overflow-x: auto;
			scrollbar-width: none;
		}
		.mix::-webkit-scrollbar {
			display: none;
		}
	}
</style>
