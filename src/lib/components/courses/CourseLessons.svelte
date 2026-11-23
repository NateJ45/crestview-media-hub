<script lang="ts">
	// A course's lessons in order, then the quiz: a numbered circle (a check when done), the
	// title, summary and minutes, "Up next" on the next one. Each row is a link.
	import Icon from '#lib/components/Icon.svelte';
	import { Badge } from '#lib/components/ui/index.js';

	let {
		base,
		lessons,
		nextId,
		passed,
		questions,
		passMark,
		tries
	}: {
		base: string;
		lessons: {
			id: string;
			n: number;
			title: string;
			summary: string;
			minutes: number;
			videos: number;
			doneAt: string | null;
		}[];
		nextId: string | null;
		passed: boolean;
		questions: number;
		passMark: number;
		tries: { score: number }[];
	} = $props();
</script>

<ol class="lessons" role="list">
	{#each lessons as l (l.id)}
		<li class:next={l.id === nextId}>
			<a href="{base}/{l.id}">
				<span class="num" class:done={l.doneAt} aria-hidden="true">
					{#if l.doneAt}<Icon name="check" size={18} />{:else}{l.n}{/if}
				</span>
				<span class="body">
					<span class="title">{l.title}</span>
					{#if l.summary}<span class="sum">{l.summary}</span>{/if}
					<span class="lmeta">
						{l.minutes} min{#if l.videos}, with a Churchfront video{/if}
						{#if l.doneAt}<span class="sr-only">, done</span>{/if}
					</span>
				</span>
				{#if l.id === nextId}<Badge tone="info">Up next</Badge>{/if}
			</a>
		</li>
	{/each}
	<li class:next={!nextId && !passed}>
		<a href="{base}/quiz">
			<span class="num" class:done={passed} aria-hidden="true">
				{#if passed}<Icon name="check" size={18} />{:else}?{/if}
			</span>
			<span class="body">
				<span class="title">Quiz</span>
				<span class="sum">
					{questions} questions. {passMark}% to pass, and you can take it as often as you like.
				</span>
				{#if tries.length}
					<span class="lmeta">
						Best so far {Math.max(...tries.map((t) => t.score))}%, {tries.length}
						{tries.length === 1 ? 'try' : 'tries'}
					</span>
				{/if}
			</span>
			{#if passed}<Badge tone="ok">Passed</Badge>{/if}
		</a>
	</li>
</ol>

<style>
	.lessons {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.lessons li + li {
		border-top: 1px solid var(--ln);
	}
	.lessons a {
		display: flex;
		align-items: flex-start;
		gap: var(--s-4);
		padding: var(--s-4) var(--card-pad);
		min-height: 48px;
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	.lessons a:hover,
	.lessons a:focus-visible {
		background: var(--sf2);
	}
	.next a {
		background: var(--youbg);
	}
	.num {
		flex: none;
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		border: 2px solid var(--ln);
		font-weight: 600;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.num.done {
		border-color: var(--ok);
		background: var(--okbg);
		color: var(--ok);
	}
	.body {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
	}
	.title {
		font-weight: 600;
	}
	.sum,
	.lmeta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
