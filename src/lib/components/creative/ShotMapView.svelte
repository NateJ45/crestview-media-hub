<script lang="ts">
	// A room's shot spots (docs/REFERENCE.md "Shot spots", DESIGN.md "Shot spots"): the drawn room with its
	// spots and keep-clear areas, "Spots for..." chips that light only the spots for a kind of
	// service, and the spots as cards with a sample picture (the text version, and the phone's
	// main way in): a rail beside the room from 1024px, a grid under it below. A spot opens its
	// sheet (a panel at the right from 1024px, from the bottom on a phone). `lit` comes from a shoot ("Where to stand"); a leader choosing spots for a
	// shoot (`choosing`) ticks spots instead and saves them in one go.
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import ShotCanvas from './ShotCanvas.svelte';
	import SpotSheet from './SpotSheet.svelte';
	import { Button, Card, Chip, ChipRow, Field, Hidden, Sheet } from '#lib/components/ui/index.js';
	import { MESSAGE_MAX } from '#lib/feedback.js';
	import {
		SPOT_JOB_WORDS,
		SPOT_TAG_WORDS,
		defaultSpot,
		spotsFor,
		tagsInUse,
		type SpotTag
	} from '#lib/shot-spots.js';
	import type { SamplePhoto, ShotMap } from '#lib/server/shot-spots.js';
	import { toast } from '#lib/toast.svelte.js';

	let {
		map,
		photos,
		lit: shootLit = [],
		shootTitle = '',
		choosing = null,
		canSuggest = false,
		problem = null
	}: {
		map: ShotMap;
		photos: Record<string, SamplePhoto>;
		/** A shoot's chosen spots ("Where to stand"), lit on open. */
		lit?: string[];
		shootTitle?: string;
		/** A leader picking spots for this shoot id. */
		choosing?: { shoot: string; title: string; picked: string[] } | null;
		canSuggest?: boolean;
		problem?: string | null;
	} = $props();

	let tag = $state<SpotTag | ''>('');
	let picked = $state<string | null>(null);
	let sheetOpen = $state(false);
	let suggestOpen = $state(false);
	let suggestPart = $state('');
	let message = $state('');
	let busy = $state(false);
	let chosen = $state<string[]>([]);
	$effect(() => {
		chosen = choosing ? [...choosing.picked] : [];
	});

	const boxes = $derived(
		map.boxes.map((b) => ({ ...b, gearId: '', status: 'installed' as const }))
	);
	const spotOf = (id: string) => map.spots[id] ?? defaultSpot();
	const tags = $derived(tagsInUse(map.spots));
	const litSet = $derived.by(() => {
		if (choosing) return new Set(chosen);
		if (tag) return new Set(spotsFor(boxes, map.spots, tag));
		if (shootLit.length) return new Set(shootLit);
		return null;
	});
	const spotBoxes = $derived(map.boxes.filter((b) => spotOf(b.id).type === 'spot'));
	const keepBoxes = $derived(map.boxes.filter((b) => spotOf(b.id).type === 'keep-clear'));
	const pickedBox = $derived(map.boxes.find((b) => b.id === picked) ?? null);

	function open(id: string) {
		if (choosing) {
			if (spotOf(id).type !== 'spot') return;
			chosen = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
			return;
		}
		picked = id;
		sheetOpen = true;
	}
	const ordered = (ids: string[]) =>
		map.boxes.filter((b) => ids.includes(b.id)).map((b) => b.label);
</script>

<div class="shot-map" data-tour="spots-map">
	{#if choosing}
		<form
			method="post"
			action="?/choose"
			class="choosing choose-bar"
			use:enhance={() => {
				busy = true;
				return async ({ result, update }) => {
					busy = false;
					if (result.type === 'success')
						toast.show?.({ tone: 'ok', message: 'Spots saved for the shoot.' });
					await update({ reset: false });
				};
			}}
		>
			<p role="status">
				Tick the spots for <strong>{choosing.title}</strong>. {chosen.length}
				{chosen.length === 1 ? 'spot' : 'spots'} picked.
			</p>
			<Hidden fields={{ shoot: choosing.shoot, spots: chosen.join(',') }} />
			<Button type="submit" {busy}>Save spots for the shoot</Button>
			{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
		</form>
	{:else if shootLit.length}
		<p class="choosing" role="status">
			{#if shootTitle}
				Where to stand for <strong>{shootTitle}</strong>: {ordered(shootLit).join(', ')}.
			{:else}
				Where to stand: <strong>{ordered(shootLit).join(', ')}</strong>.
			{/if}
		</p>
	{/if}
	{#if tags.length && !choosing}
		<div data-tour="spots-for">
			<ChipRow label="Spots for" kind="filter" wrap>
				<Chip label="Every spot" selected={!tag} onclick={() => (tag = '')} />
				{#each tags as t (t)}
					<Chip
						label={SPOT_TAG_WORDS[t]}
						selected={tag === t}
						onclick={() => (tag = tag === t ? '' : t)}
					/>
				{/each}
			</ChipRow>
		</div>
	{/if}

	<div class="layout">
		<div class="canvas">
			<ShotCanvas
				map={{ width: map.width, height: map.height, boxes: map.boxes }}
				spots={map.spots}
				{photos}
				picked={choosing ? null : picked}
				lit={litSet}
				label="Shot spots in {map.room}"
				onpick={open}
			/>
		</div>
		<Card title="Spots" figure={spotBoxes.length} pad="md">
			{#if spotBoxes.length}
				<ul class="spots" data-tour="spots-list">
					{#each spotBoxes as b (b.id)}
						{@const s = spotOf(b.id)}
						{@const t = s.samples.map((x) => photos[x]).find(Boolean)}
						{@const on = choosing ? chosen.includes(b.id) : !litSet || litSet.has(b.id)}
						<li class:off={!on}>
							<button
								type="button"
								class="spot"
								class:picked={!choosing && picked === b.id && sheetOpen}
								data-job={s.job}
								aria-pressed={choosing ? chosen.includes(b.id) : undefined}
								onclick={() => open(b.id)}
							>
								<span class="pic">
									{#if t}
										<img src={t.src} alt="" loading="lazy" />
									{:else}
										<PhotoPlaceholder
											tone={s.job === 'video' ? 'video' : 'photo'}
											icon={s.job === 'video' ? 'video' : 'camera'}
										/>
									{/if}
									{#if choosing}
										<span class="tick" aria-hidden="true">
											{#if chosen.includes(b.id)}<Icon name="check" size={16} stroke={2.6} />{/if}
										</span>
									{/if}
								</span>
								<span class="words">
									<strong>{b.label}</strong>
									<span class="job">{SPOT_JOB_WORDS[s.job]}</span>
									{#if s.lens}<span>{s.lens}</span>{/if}
								</span>
							</button>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="empty">No spots on this map yet.</p>
			{/if}
			{#if keepBoxes.length}
				<h3 class="sub">Keep clear</h3>
				<ul class="keeps">
					{#each keepBoxes as b (b.id)}
						<li><strong>{b.label}</strong>: {spotOf(b.id).note}</li>
					{/each}
				</ul>
			{/if}
		</Card>
	</div>

	{#if !choosing && canSuggest}
		<div class="foot">
			<Button
				variant="quiet"
				icon="edit"
				onclick={() => {
					suggestPart = '';
					suggestOpen = true;
				}}
			>
				Suggest a change to this map
			</Button>
		</div>
	{/if}
</div>

{#if pickedBox}
	<SpotSheet
		bind:open={sheetOpen}
		name={pickedBox.label}
		spot={spotOf(pickedBox.id)}
		{photos}
		onsuggest={canSuggest
			? () => {
					suggestPart = pickedBox.id;
					sheetOpen = false;
					suggestOpen = true;
				}
			: undefined}
	/>
{/if}

<Sheet
	bind:open={suggestOpen}
	title="Suggest a change"
	subtitle="A leader decides. The map does not change until they save it."
	side="right"
>
	<form
		method="post"
		action="?/suggest"
		use:enhance={() => {
			busy = true;
			return async ({ result, update }) => {
				busy = false;
				if (result.type === 'success') {
					toast.show?.({ tone: 'ok', message: 'Thank you. A leader will see it.' });
					message = '';
					suggestOpen = false;
				}
				await update({ reset: false, invalidateAll: false });
			};
		}}
	>
		<Field
			label="What is it about?"
			id="spot-suggest-part"
			type="select"
			options={[
				{ value: '', label: 'The map as a whole' },
				...map.boxes.map((b) => ({ value: b.id, label: b.label }))
			]}
			bind:value={suggestPart}
		/>
		<Field
			label="What should change?"
			id="spot-suggest-message"
			name="message"
			type="textarea"
			rows={4}
			maxlength={MESSAGE_MAX}
			placeholder="For example: a pillar is in the way from here now"
			bind:value={message}
			error={problem ?? undefined}
		/>
		<input type="hidden" name="part" value={suggestPart} />
		<Button type="submit" size="lg" full disabled={!message.trim() || busy}>Send suggestion</Button>
	</form>
</Sheet>

<style>
	.shot-map {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.choosing {
		margin: 0;
		padding: var(--s-2h) var(--s-3);
		border-radius: var(--r-lg);
		background: var(--sf2);
		color: var(--ink);
	}
	.choose-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
		position: sticky;
		top: var(--s-2);
		z-index: var(--z-sticky);
	}
	.choose-bar p {
		margin: 0;
	}
	.choose-bar .problem {
		flex-basis: 100%;
	}
	.layout {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: minmax(0, 1fr);
		align-items: start;
	}
	@media (min-width: 1024px) {
		.layout {
			grid-template-columns: minmax(0, 1fr) minmax(17rem, 22rem);
		}
	}
	.spots,
	.keeps {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Cards with the view from each spot: two across on a phone and in the rail, more between. */
	.spots {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.5rem), 1fr));
		gap: var(--s-3);
	}
	.spots li {
		min-width: 0;
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.spots li.off {
		opacity: 0.5;
	}
	.spot {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		width: 100%;
		padding: 0;
		border: 0;
		background: none;
		color: var(--ink);
		text-align: left;
		cursor: pointer;
		font: inherit;
		border-radius: var(--r-sm);
	}
	.spot:focus-visible {
		outline: var(--ring-w-2) solid var(--ring);
		outline-offset: var(--ring-w-2);
	}
	.pic {
		position: relative;
		display: block;
		aspect-ratio: 4 / 3;
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--photobg);
		box-shadow: var(--ring);
		transition: box-shadow var(--dur-1) var(--ease-out);
	}
	.spot[data-job='video'] .pic {
		background: var(--videobg);
	}
	.spot:hover .pic,
	.spot.picked .pic,
	.spot[aria-pressed='true'] .pic {
		box-shadow: var(--ring-acc);
	}
	.pic img,
	.pic :global(.monitor),
	.pic :global(.panel) {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.words {
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		min-width: 0;
	}
	.words strong {
		overflow-wrap: anywhere;
		line-height: var(--lh-head);
	}
	.words span {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.spot[data-job='photo'] .job {
		color: var(--photo);
	}
	.spot[data-job='video'] .job {
		color: var(--video);
	}
	.tick {
		position: absolute;
		top: var(--s-2);
		right: var(--s-2);
		display: grid;
		place-items: center;
		width: var(--s-6);
		height: var(--s-6);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring);
		color: var(--acc);
	}
	.spot[aria-pressed='true'] .tick {
		box-shadow: var(--ring-acc);
	}
	.sub {
		margin: 0;
		margin-top: var(--s-4);
		padding: var(--s-3) 0 var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.keeps {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		font-size: var(--t-sm);
	}
	.empty {
		margin: 0;
		color: var(--ink2);
	}
	.foot {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.problem {
		margin: 0;
		color: var(--ink);
	}
	@media (prefers-reduced-motion: reduce) {
		.spots li,
		.pic {
			transition: none;
		}
	}
</style>
