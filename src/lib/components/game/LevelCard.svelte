<script lang="ts">
	// The Progress page's lead (DESIGN.md "Progress"): your ring, your level and its name, what you
	// have done so far as plain figures beside them, then how far it is to the next level. Only what
	// is there is counted (`figures`), so a newcomer never reads a row of noughts.
	import AvatarRing from './AvatarRing.svelte';
	import XpGauge from './XpGauge.svelte';
	import { accentColor, type AccentId, type FrameId } from '#lib/rewards.js';
	import { MAX_LEVEL, type LevelInfo } from '#lib/xp.js';

	let {
		name,
		level,
		accent,
		frame,
		figures = []
	}: {
		name: string;
		level: LevelInfo;
		accent: AccentId;
		frame: FrameId;
		/** "1 Sunday served", "2 lessons done": a number and its words. */
		figures?: { n: number; word: string }[];
	} = $props();
	const colour = $derived(accentColor(accent, level.def.level));
</script>

<div class="lvl">
	<div class="top" class:counted={figures.length > 0}>
		<div class="who">
			<AvatarRing {name} level={level.def.level} {accent} {frame} size={72} />
			<div>
				<p class="kick">Level {level.def.level} of {MAX_LEVEL}</p>
				<h2>{level.def.title}</h2>
				<p class="small">{level.def.blurb}</p>
			</div>
		</div>
		{#if figures.length}
			<ul class="figures" style:--n={figures.length}>
				{#each figures as f (f.word)}
					<li><strong>{f.n}</strong> <span class="small">{f.word}</span></li>
				{/each}
			</ul>
		{/if}
	</div>
	<XpGauge {level} {colour} />
</div>

<style>
	.lvl {
		container: level / inline-size;
		display: grid;
		gap: var(--s-4);
	}
	.top {
		display: grid;
		gap: var(--s-4);
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-4);
	}
	.kick {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		text-transform: uppercase;
		letter-spacing: var(--track-caps);
		color: var(--ink2);
	}
	h2 {
		margin: 0;
		font-size: var(--t-2xl);
		line-height: var(--lh-tight);
	}
	.small {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.figures {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.figures li {
		display: grid;
		align-content: start;
		line-height: var(--lh-head);
	}
	strong {
		font-size: var(--t-xl);
		font-variant-numeric: tabular-nums;
	}
	@container level (min-width: 17rem) {
		.figures {
			grid-template-columns: repeat(var(--n), minmax(0, 1fr));
		}
	}
	/* Room for the figures beside the level, a hairline between each. */
	@container level (min-width: 44rem) {
		.counted {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
		}
		.figures {
			grid-template-columns: repeat(var(--n), minmax(7rem, auto));
			gap: 0;
		}
		.figures li {
			padding-inline: var(--s-5);
			border-left: 1px solid var(--ln);
		}
	}
</style>
