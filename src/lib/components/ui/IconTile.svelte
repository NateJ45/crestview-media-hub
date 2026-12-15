<script lang="ts">
	// An icon: what a card, row or column is, at a glance. Name it with `sem` (a key in
	// #lib/semantics.ts) or give `icon` and `hue`. Decorative: the word it stands beside always
	// carries the meaning.
	// Quiet by default (the calmer hub, DESIGN.md "Icons and semantics"): a plain grey icon in the
	// same box, no tinted square. The tinted square is kept for a job (sound, pp, cam, stream,
	// photo, video), for status (ok, warn) and where a caller asks with `tinted`.
	import Icon from '../Icon.svelte';
	import { sem as lookup, type Hue, type SemIcon } from '#lib/semantics.js';

	let {
		sem,
		icon,
		hue,
		size = 'md',
		tinted = false,
		plain = false
	}: {
		sem?: string;
		icon?: SemIcon;
		hue?: Hue;
		size?: 'sm' | 'md' | 'lg';
		/** Draw the tinted square (a few dashboards). Jobs and status always are. */
		tinted?: boolean;
		/** Never draw the tinted square, even for a job colour: for a row or header with no word beside it. */
		plain?: boolean;
	} = $props();

	const KEEP: readonly string[] = ['sound', 'pp', 'cam', 'stream', 'photo', 'video', 'ok', 'warn'];
	const entry = $derived(lookup(sem ?? 'fallback'));
	const colour = $derived(!plain && (tinted || KEEP.includes(hue ?? entry.hue)));
	const GLYPH = { sm: 15, md: 18, lg: 24 };
</script>

<span class="tile {size}" class:plain={!colour} data-hue={hue ?? entry.hue} aria-hidden="true">
	<Icon name={icon ?? entry.icon} size={GLYPH[size]} stroke={2.1} />
</span>

<style>
	.tile {
		flex: none;
		display: inline-grid;
		place-items: center;
		border-radius: var(--r-sm);
		background: var(--huebg);
		color: var(--hue);
		box-shadow: inset 0 0 0 var(--ring-w-1) color-mix(in srgb, var(--hue) 22%, transparent);
	}
	.plain {
		background: transparent;
		color: var(--ink3);
		box-shadow: none;
	}
	.sm {
		width: 1.625rem;
		height: 1.625rem;
		border-radius: var(--r-xs);
	}
	.md {
		width: 2.25rem;
		height: 2.25rem;
	}
	.lg {
		width: 3rem;
		height: 3rem;
		border-radius: var(--r-btn);
	}
</style>
