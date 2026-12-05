<script lang="ts">
	// One spot, opened from the shots map (docs/REFERENCE.md "Shot spots"): the sample pictures first, as a
	// photo-spot app pins a place with what it looks like from there, then what works there. A spot
	// with no cleared sample draws the job's panel. A keep-clear area says why, naming the place.
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import Facts from '#lib/components/events/Facts.svelte';
	import { Button, Sheet, StatusChip } from '#lib/components/ui/index.js';
	import { SPOT_JOB_WORDS, SPOT_TAG_WORDS, type SpotDetails } from '#lib/shot-spots.js';
	import type { SamplePhoto } from '#lib/server/shot-spots.js';

	let {
		open = $bindable(false),
		name,
		spot,
		photos,
		onsuggest
	}: {
		open?: boolean;
		name: string;
		spot: SpotDetails;
		photos: Record<string, SamplePhoto>;
		/** "Suggest a change" for this spot; absent when the reader cannot send feedback. */
		onsuggest?: () => void;
	} = $props();

	const keep = $derived(spot.type === 'keep-clear');
	const shown = $derived(spot.samples.map((id) => photos[id]).filter(Boolean));
	let index = $state(0);
	$effect(() => {
		void name;
		index = 0;
	});
	const current = $derived(shown[Math.min(index, shown.length - 1)]);
</script>

<Sheet
	bind:open
	title={name}
	subtitle={keep ? 'Keep clear' : SPOT_JOB_WORDS[spot.job]}
	side="right"
>
	<div class="spot">
		{#if keep}
			<p class="keep-why">
				<StatusChip label="Keep clear" tone="neutral" />
				<span>{spot.note}</span>
			</p>
			<p class="quiet">
				Stand somewhere else while this is in use. The map names places, never people.
			</p>
		{:else}
			<figure class="shots" data-job={spot.job}>
				{#if current}
					<img
						src={current.src}
						srcset={current.srcset}
						sizes="(min-width: 1024px) 28rem, 100vw"
						alt={current.alt}
						width={current.width}
						height={current.height}
						style:object-position={current.objectPosition}
					/>
				{:else}
					<PhotoPlaceholder
						tone={spot.job === 'video' ? 'video' : 'photo'}
						icon={spot.job === 'video' ? 'video' : 'camera'}
					/>
				{/if}
				{#if shown.length > 1}
					<div class="dots" role="group" aria-label="Sample pictures">
						{#each shown as p, i (p.id)}
							<button
								type="button"
								class:on={i === index}
								aria-label="Picture {i + 1} of {shown.length}"
								aria-pressed={i === index}
								onclick={() => (index = i)}
							></button>
						{/each}
					</div>
				{/if}
			</figure>
			{#if shown.length}<p class="quiet">From here, on an earlier shoot.</p>{/if}
			<Facts
				rows={[
					{ label: 'Lens and settings', value: spot.lens || null },
					{ label: 'Light', value: spot.light || null },
					{ label: 'Keep clear', value: spot.note || null }
				]}
			/>
			{#if spot.tags.length}
				<ul class="tags" aria-label="Good for">
					{#each spot.tags as t (t)}<li>
							<StatusChip label={SPOT_TAG_WORDS[t]} tone="neutral" />
						</li>{/each}
				</ul>
			{/if}
		{/if}
		{#if onsuggest}
			<Button variant="quiet" icon="edit" onclick={onsuggest}>Suggest a change</Button>
		{/if}
	</div>
</Sheet>

<style>
	.spot {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.shots {
		position: relative;
		margin: 0;
		border-radius: var(--r-lg);
		overflow: hidden;
		aspect-ratio: 4 / 3;
		background: var(--sf2);
	}
	.shots img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.shots :global(.ph) {
		height: 100%;
	}
	.dots {
		position: absolute;
		inset: auto 0 var(--s-2) 0;
		display: flex;
		justify-content: center;
		gap: var(--s-1);
	}
	.dots button {
		width: var(--s-6);
		height: var(--s-6);
		border: 0;
		padding: 0;
		background: transparent;
		cursor: pointer;
		display: grid;
		place-items: center;
	}
	.dots button::before {
		content: '';
		width: var(--s-2);
		height: var(--s-2);
		border-radius: var(--r-pill);
		background: var(--white);
		opacity: 0.6;
		box-shadow: var(--shadow);
		transition:
			opacity var(--dur-1) var(--ease-out),
			width var(--dur-1) var(--ease-out);
	}
	.dots button.on::before {
		opacity: 1;
		width: var(--s-4);
	}
	.dots button:focus-visible {
		outline: var(--ring-w-2) solid var(--white);
		border-radius: var(--r-pill);
	}
	.keep-why {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
	}
	.quiet {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.dots button::before {
			transition: none;
		}
	}
</style>
