<script lang="ts">
	// The player's controls (DESIGN.md "Music player"): play or pause, back 10 seconds, a slower
	// speed, and the place in the recording as a slider the arrow keys move. The same in a row and
	// in the bar.
	import Icon from '#lib/components/Icon.svelte';
	import { clock, player, speedWords } from '#lib/music-player.svelte.js';

	const total = $derived(Math.max(1, Math.round(player.length)));
</script>

<div class="controls">
	<div class="buttons">
		<button
			type="button"
			class="play"
			aria-label={player.playing ? 'Pause' : 'Play'}
			onclick={() => player.again()}
		>
			<Icon name={player.playing ? 'pause' : 'play'} size={20} stroke={2.4} />
		</button>
		<button type="button" class="quiet" aria-label="Back 10 seconds" onclick={player.back}>
			Back 10s
		</button>
		<button
			type="button"
			class="quiet"
			aria-label="{speedWords(player.rate)}. Change the speed"
			onclick={() => player.nextSpeed()}
		>
			{speedWords(player.rate)}
		</button>
	</div>
	<div class="place">
		<span class="t">{clock(player.at)}</span>
		<input
			type="range"
			min="0"
			max={total}
			step="1"
			value={Math.min(total, Math.round(player.at))}
			disabled={!player.length}
			aria-label="Place in the recording"
			aria-valuetext="{clock(player.at)} of {clock(player.length)}"
			oninput={(e) => player.seek(Number(e.currentTarget.value))}
		/>
		<span class="t">{player.length ? clock(player.length) : '-:--'}</span>
	</div>
	{#if player.problem}<p role="alert">{player.problem}</p>{/if}
</div>

<style>
	.controls {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1);
	}
	.place {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
	}
	input {
		flex: 1;
		min-width: 0;
		height: var(--tap);
		margin: 0;
		accent-color: var(--acc);
		cursor: pointer;
	}
	.t {
		flex: none;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	button {
		border: 0;
		font: inherit;
		cursor: pointer;
	}
	.play {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border-radius: var(--r-pill);
		background: var(--btn);
		color: var(--btnink);
	}
	.quiet {
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		background: none;
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.quiet:hover {
		background: var(--sf2);
	}
	button:focus-visible,
	input:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	p {
		margin: 0;
		color: var(--badink);
		font-size: var(--t-sm);
	}
</style>
