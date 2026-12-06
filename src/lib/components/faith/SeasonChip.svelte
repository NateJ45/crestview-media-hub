<script lang="ts">
	// The season as a word beside its accent (DESIGN.md "Faith across the hub"): one chip for the
	// reader, /my/faith, the home module, the faith card and the #devotions room, so the season
	// reads the same everywhere. The word comes from the church-year code (SEASON_NAME); the swatch
	// is the season's mark mixed toward the ink it sits on, so it keeps contrast on an office
	// colour and on a plain card. Never red or green as state, never colour without the word.
	import { SEASON_LOOK, SEASON_NAME, type Season } from '#lib/church-year.js';

	let {
		season,
		onOffice = false
	}: {
		season: Season;
		/** On an office's identity colour (the band, the module, a room header) rather than a card. */
		onOffice?: boolean;
	} = $props();
</script>

<span class="season-chip" class:on-office={onOffice} data-season={SEASON_LOOK[season]}>
	<span class="swatch" aria-hidden="true"></span>{SEASON_NAME[season]}
</span>

<style>
	.season-chip {
		--chip-ink: var(--ink);
		--chip-line: var(--ln2);
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-1) var(--s-3);
		border: 1px solid var(--chip-line);
		border-radius: var(--r-pill);
		color: var(--chip-ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-tight);
		white-space: nowrap;
	}
	.on-office {
		--chip-ink: var(--office-ink);
		--chip-line: var(--office-ink2);
	}
	.swatch {
		flex: none;
		width: var(--s-2);
		height: var(--s-2);
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--season-mark, var(--ink2)) 45%, var(--chip-ink));
	}
</style>
