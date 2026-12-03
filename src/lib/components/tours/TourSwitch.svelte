<script lang="ts">
	// "Turn off tips and tours": one switch, in Settings and in "Tours and help".
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import type { TourState } from '#lib/tours/types.js';

	const off = $derived(tourStore.off ?? (page.data.tours as TourState | undefined)?.off ?? false);
</script>

<button
	type="button"
	class="sw"
	role="switch"
	aria-checked={off}
	onclick={() => tourStore.setOff(!off)}
>
	<span class="words">
		<span class="name">Turn off tips and tours</span>
		<span class="note">
			{off ? 'Nothing pops up. You can still replay a tour.' : 'Small prompts can show.'}
		</span>
	</span>
	<span class="state" aria-hidden="true">
		<span class="track">
			<span class="knob"><Icon name={off ? 'check' : 'close'} size={12} stroke={3} /></span>
		</span>
		<span class="word">{off ? 'Turned off' : 'Showing'}</span>
	</span>
</button>

<style>
	.sw {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		width: 100%;
		min-height: var(--btn-h-lg);
		padding: var(--s-2) 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.sw:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.words {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.name {
		font-weight: var(--w-semi);
	}
	.note {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.state {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.track {
		width: 46px;
		height: 26px;
		padding: var(--s-1);
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring-2);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.knob {
		display: grid;
		place-items: center;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--ink2);
		color: var(--sf);
		transition: transform var(--dur-2) var(--ease-out);
	}
	[aria-checked='true'] .track {
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	[aria-checked='true'] .knob {
		transform: translateX(20px);
		background: var(--acc);
	}
	@media (prefers-reduced-motion: reduce) {
		.knob {
			transition: none;
		}
	}
</style>
