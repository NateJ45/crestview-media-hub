<script lang="ts">
	// Your rank on one job path (docs/DESIGN.md "Console feel"): Shadowing, Training, Trained, in
	// the Training tab's own words, with the stages you have reached filled in the job's colour.
	// Your own place only, never a leaderboard. A step you tick or a sign-off that lands gives the
	// stage a short earned moment (a ring that opens once and a line saying so), then it settles.
	// The stage you are at is always named in words, so colour is never the only cue.
	import Icon from '../Icon.svelte';
	import { RANK_STAGES, pathRank } from '#lib/console.js';
	import { playSound } from '#lib/sound.js';

	let {
		level,
		done,
		total,
		tone = 'sky',
		bump = 0
	}: {
		/** The Training tab's level for this job: Trained, Training or anything else. */
		level: string;
		done: number;
		total: number;
		tone?: 'sky' | 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
		/** Goes up by one each time the person ticks a step on this page. */
		bump?: number;
	} = $props();

	const rank = $derived(pathRank(level));
	const colour = $derived(tone === 'sky' ? 'var(--sky)' : `var(--${tone}solid)`);

	let earned = $state<string | null>(null);
	let seenBump = 0;
	let seenRank = -1;
	$effect(() => {
		const i = rank.index;
		const b = bump;
		let line: string | null = null;
		if (seenRank >= 0 && i > seenRank) {
			line = `Now ${RANK_STAGES[i].label}`;
			playSound('ready');
		} else if (b > seenBump) {
			line = `Step done, ${done} of ${total}`;
			playSound('confirm');
		}
		seenBump = b;
		seenRank = i;
		if (!line) return;
		earned = line;
		const t = setTimeout(() => (earned = null), 2400);
		return () => clearTimeout(t);
	});
</script>

<div class="rank" style:--c={colour} aria-label="Your rank on this path">
	<ol>
		{#each RANK_STAGES as s, i (s.key)}
			<li
				class:reached={i < rank.index}
				class:here={i === rank.index}
				class:earned={!!earned && i === rank.index}
			>
				<span class="dot" aria-hidden="true">
					{#if i < rank.index || (i === 2 && rank.index === 2)}
						<Icon name="check" size={18} stroke={2.8} />
					{:else}
						{i + 1}
					{/if}
				</span>
				<span class="word">{s.label}</span>
				{#if i === rank.index}<span class="you">You are here</span>{/if}
			</li>
		{/each}
	</ol>
	<p class="said" role="status">
		{#if earned}<span class="moment">
				<Icon name="check" size={18} stroke={2.8} />{earned}
			</span>{/if}
	</p>
</div>

<style>
	.rank {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--s-2);
	}
	li {
		position: relative;
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
		min-width: 0;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		color: var(--ink2);
		font-weight: var(--w-semi);
		font-size: var(--t-sm);
	}
	li.reached {
		box-shadow: inset 0 0 0 1px var(--c); /* raw-ok: ring in the per-instance colour; no ring token takes a variable colour */
		color: var(--ink);
	}
	li.here {
		background: var(--sf);
		box-shadow: inset 0 0 0 2px var(--c); /* raw-ok: ring in the per-instance colour; no ring token takes a variable colour */
		color: var(--ink);
	}
	.dot {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		background: var(--sf);
		box-shadow: var(--ring-2);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
	}
	.reached .dot,
	.here .dot {
		background: var(--c);
		box-shadow: none;
		color: var(--sf);
	}
	.word {
		min-width: 0;
		overflow-wrap: anywhere;
		font-weight: var(--w-bold);
	}
	.you {
		flex-basis: 100%;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.said {
		margin: 0;
		min-height: 1.6rem;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ok);
	}
	.moment {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
	}
	@media (prefers-reduced-motion: no-preference) {
		.earned .dot {
			animation: earn var(--dur-3) var(--ease-out) 1;
		}
		.moment {
			animation: say var(--dur-2) var(--ease-out) both;
		}
	}
	@keyframes earn {
		30% {
			box-shadow: 0 0 0 8px color-mix(in srgb, var(--c) 35%, transparent); /* raw-ok: one-off earn pulse halo in the dot colour */
			transform: scale(1.12);
		}
	}
	@keyframes say {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
	}
	@media (max-width: 479.98px) {
		ol {
			grid-template-columns: 1fr;
		}
	}
</style>
