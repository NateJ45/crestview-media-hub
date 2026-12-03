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
		pool,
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
		/** The whole pool when a try draws fewer. */
		pool?: number;
		passMark: number;
		tries: { score: number }[];
	} = $props();
</script>

<ol class="lessons" role="list">
	{#each lessons as l (l.id)}
		<li class:next={l.id === nextId} class:done={!!l.doneAt}>
			<a href="{base}/{l.id}">
				<span class="num" aria-hidden="true">
					{#if l.doneAt}<Icon name="check" size={18} />{:else}{l.n}{/if}
				</span>
				<span class="body">
					<span class="title">{l.title}</span>
					{#if l.summary}<span class="sum">{l.summary}</span>{/if}
					<span class="lmeta" class:novid={!l.videos}>
						<span class="lmin">{l.minutes} min</span>{#if l.videos}<span class="vid">
								<span class="lmin">, </span>with a Churchfront video
							</span>{/if}
						{#if l.doneAt}<span class="visually-hidden">, done</span>{/if}
					</span>
				</span>
				{#if l.doneAt}<Badge tone="ok">Done</Badge>{:else if l.id === nextId}<Badge tone="info">
						Up next
					</Badge>{/if}
				<span class="rmin" aria-hidden="true">{l.minutes} min</span>
			</a>
		</li>
	{/each}
	<li class="quiz" class:next={!nextId && !passed} class:done={passed}>
		<a href="{base}/quiz">
			<span class="num" aria-hidden="true">
				{#if passed}<Icon name="medal" size={20} />{:else}<Icon
						name="medal"
						size={20}
						stroke={1.5}
					/>{/if}
			</span>
			<span class="body">
				<span class="title">
					<span class="wide">Quiz</span>
					<span class="phone">
						Final exam: {questions} questions{pool && pool !== questions ? ' from ' + pool : ''}, {passMark}%
						passes
					</span>
				</span>
				<span class="sum">
					{questions} questions{pool && pool !== questions ? ` drawn from a pool of ${pool}` : ''}. {passMark}%
					to pass, and you can take it as often as you like.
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
	/* A path: numbered stops joined by a line that fills in as you go (done = ok colour). */
	.lessons {
		margin: 0;
		padding: var(--s-2) 0;
		list-style: none;
	}
	.lessons li {
		position: relative;
	}
	/* The connector between this stop and the next one. */
	.lessons li:not(:last-child)::after {
		content: '';
		position: absolute;
		left: calc(
			var(--card-pad) + 19px
		); /* raw-ok: puts the line through the middle of the lesson dot */
		top: calc(var(--s-4) + var(--s-10));
		bottom: calc(-1 * var(--s-4) + var(--s-h));
		width: 3px;
		border-radius: var(--r-hair);
		background: var(--ln);
		z-index: 0;
	}
	.lessons li.done:not(:last-child)::after {
		background: var(--ok);
	}
	.lessons a {
		position: relative;
		z-index: 1;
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
		width: 40px;
		height: 40px;
		border-radius: 50%;
		border: 3px solid var(--ln);
		background: var(--sf);
		font-weight: var(--w-bold);
		color: var(--ink2);
		transition:
			background-color var(--dur-2) var(--ease-out),
			border-color var(--dur-2) var(--ease-out);
	}
	.done .num {
		border-color: var(--ok);
		background: var(--ok);
		color: var(--sf);
	}
	.next .num {
		border-color: var(--acc);
		color: var(--acc);
		--own-shadow: 0 0 0 4px var(--accbg);
		box-shadow: var(--own-shadow);
	}
	.body {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: var(--s-h);
		padding-top: var(--s-h);
	}
	.title {
		font-weight: var(--w-semi);
	}
	.done .title {
		color: var(--ink2);
	}
	.sum,
	.lmeta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* Minutes sit at the row's right end on a phone; the exam row says its rule in one line. */
	.rmin,
	.phone {
		display: none;
	}
	@media (max-width: 639.98px) {
		.rmin {
			display: inline;
			flex: none;
			align-self: center;
			color: var(--ink2);
			font-size: var(--t-sm);
			font-variant-numeric: tabular-nums;
		}
		.lmin,
		.quiz .sum,
		.quiz .wide,
		.lmeta.novid {
			display: none;
		}
		.quiz .phone {
			display: inline;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.num {
			transition: none;
		}
	}
</style>
