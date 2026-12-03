<script lang="ts">
	// "Next up": up to three concrete next actions, each with its XP and a link straight to it.
	// A quest type is an icon, a colour and a word, so none relies on colour. Calm: nothing here
	// expires, nothing is "behind". Rows reflow with a flip when the list changes.
	import { flip } from 'svelte/animate';
	import Icon from '../Icon.svelte';
	import { prefersReducedMotion } from '#lib/motion.js';
	import { QUEST_INFO, type Quest } from '#lib/xp.js';

	let {
		quests,
		empty = true,
		compact = false
	}: { quests: Quest[]; empty?: boolean; compact?: boolean } = $props();
	const glide = (n: Element, f: { from: DOMRect; to: DOMRect }) =>
		prefersReducedMotion() ? { duration: 0 } : flip(n, f, { duration: 200 });
</script>

{#if quests.length}
	<ul class="quests" class:compact>
		{#each quests as q (q.id)}
			{@const info = QUEST_INFO[q.type]}
			<li animate:glide style:--h="var(--game-{info.hue})">
				<a href={q.href} class="q sweep">
					<span class="ic" aria-hidden="true"><Icon name={info.icon as never} size={20} /></span>
					<span class="tx">
						<span class="kind">
							{info.label}
							{#if compact && q.xp}<em>
									<Icon name="bolt" size={11} stroke={2.6} />+{q.xp} XP
								</em>{/if}
						</span>
						<strong>{q.title}</strong>
						{#if !compact}<span class="where">{q.where}</span>{/if}
					</span>
					{#if q.xp && !compact}
						<span class="xp"><Icon name="bolt" size={14} stroke={2.4} />+{q.xp} XP</span>
					{/if}
				</a>
			</li>
		{/each}
	</ul>
{:else if empty}
	<p class="none">You are all caught up. Open a course or a job path whenever you fancy more.</p>
{/if}

<style>
	.quests {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.q {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 56px;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: inset 3px 0 0 var(--h);
		color: var(--ink);
		text-decoration: none;
		transition: background var(--dur-1) var(--ease-out);
	}
	.q:hover {
		background: color-mix(in srgb, var(--h) 10%, var(--sf2));
	}
	.q:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.ic {
		flex-shrink: 0;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--h) 16%, var(--sf));
		color: var(--h);
	}
	.tx {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		line-height: var(--lh-head);
	}
	.kind {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--h);
	}
	.tx strong {
		overflow-wrap: anywhere;
	}
	.where {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.xp {
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		gap: var(--s-h);
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--h) 14%, var(--sf));
		color: var(--h);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.compact {
		justify-content: flex-start;
	}
	.compact .q {
		min-height: 0;
		padding: var(--s-2);
		gap: var(--s-2);
	}
	.compact .ic {
		width: 30px;
		height: 30px;
	}
	.compact .kind {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.compact .kind em {
		display: inline-flex;
		align-items: center;
		gap: 1px;
		font-style: normal;
		font-size: var(--t-xs);
		color: var(--h);
		letter-spacing: 0;
		text-transform: none;
		font-variant-numeric: tabular-nums;
	}
	.compact .tx strong {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		font-size: var(--t-sm);
		line-height: var(--lh-head);
	}
	.none {
		margin: 0;
		color: var(--ink2);
	}
</style>
