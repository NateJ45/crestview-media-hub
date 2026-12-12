<script lang="ts">
	// A calendar-page date block (month over day) for Sunday rows and the next-Sunday card.
	// The job colour tints it; the job's name always sits beside it in the row.
	import { dateTile } from '#lib/team.js';
	import type { JobTone } from '#lib/team.js';

	let {
		date,
		tone = 'none',
		size = 'md'
	}: { date: string; tone?: JobTone | 'worship' | 'none'; size?: 'md' | 'lg' } = $props();

	const t = $derived(dateTile(date));
</script>

<span class="tile {size} tone-{tone}" aria-hidden="true">
	<span class="m">{t.month}</span>
	<span class="d">{t.day}</span>
</span>

<style>
	.tile {
		flex-shrink: 0;
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		width: 56px;
		height: 60px;
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink);
		box-shadow: var(--ring);
		line-height: var(--lh-none);
	}
	.lg {
		width: 76px;
		height: 82px;
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.m {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		letter-spacing: normal;
		color: var(--ink2);
	}
	.d {
		margin-top: var(--s-1);
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	.lg .m {
		font-size: var(--t-base);
	}
	.lg .d {
		font-size: var(--t-2xl);
	}
	.tone-sound {
		background: var(--soundbg);
		color: var(--sound);
	}
	.tone-pp {
		background: var(--ppbg);
		color: var(--pp);
	}
	.tone-stream {
		background: var(--streambg);
		color: var(--stream);
	}
	.tone-cam {
		background: var(--cambg);
		color: var(--cam);
	}
	.tone-worship {
		background: var(--worshipbg);
		color: var(--worship);
	}
	[class*='tone-'] .m {
		color: inherit;
	}
</style>
