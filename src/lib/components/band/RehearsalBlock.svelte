<script lang="ts">
	// A band rehearsal as a member sees it (docs/DESIGN.md "Band rehearsals"): when and where, a note,
	// the run order, and the person's own "I'll be there" / "Can't make it". "Not yet" is calm and
	// never red. The answer posts to the page's own `?/rehearsal` action (the person is the signed-in
	// one, never a field). Built from `ui` parts only.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { Button, Hidden, StatusChip } from '#lib/components/ui/index.js';
	import { rehearsalWords, type Rehearsal, type RunItem } from '#lib/band-rehearsal.js';

	let {
		serviceKey,
		rehearsal,
		items,
		answer,
		canAnswer = true
	}: {
		serviceKey: string;
		rehearsal: Rehearsal;
		items: RunItem[];
		answer: '' | 'yes' | 'no';
		/** Only someone holding a seat on the service answers. */
		canAnswer?: boolean;
	} = $props();

	// The answer shows at once (DESIGN.md "Saves that show at once"): D1 only.
	const said = new Overlay<'' | 'yes' | 'no'>();
	const picked = (f: FormData) => {
		const a = f.get('answer');
		return a === 'yes' || a === 'no' ? a : '';
	};
	const shown = $derived(said.shown(serviceKey, answer));
</script>

<section class="band-rehearsal" aria-label="Rehearsal">
	<h4 class="band-rehearsal-title">Rehearsal</h4>
	<p class="band-lead">{rehearsalWords(rehearsal)}</p>
	{#if rehearsal.note}<p class="band-note band-dim">{rehearsal.note}</p>{/if}
	{#if items.length}
		<ol class="band-rehearsal-order">
			{#each items as item (item.id)}
				<li>
					{item.title}
					{#if item.kind === 'free'}<span class="band-dim"> (all together)</span>{/if}
				</li>
			{/each}
		</ol>
	{/if}
	{#if canAnswer}
		<form
			method="POST"
			action="?/rehearsal"
			use:busyEnhance={said.enhance(serviceKey, picked)}
			class="band-inline"
		>
			<Hidden fields={{ serviceKey }} />
			{#if shown}
				<StatusChip
					state="state-check"
					label={shown === 'yes' ? "You'll be at the rehearsal" : "Can't make the rehearsal"}
				/>
			{:else}
				<StatusChip label="Not yet answered" />
			{/if}
			<Button
				type="submit"
				name="answer"
				value="yes"
				size="sm"
				variant={shown === 'yes' ? 'primary' : 'secondary'}
			>
				I'll be there
			</Button>
			<Button
				type="submit"
				name="answer"
				value="no"
				size="sm"
				variant={shown === 'no' ? 'primary' : 'secondary'}
			>
				Can't make it
			</Button>
			{#if shown}
				<Button type="submit" name="answer" value="clear" size="sm" variant="quiet">
					Take back
				</Button>
			{/if}
		</form>
	{/if}
</section>

<style>
	.band-rehearsal {
		display: grid;
		gap: var(--s-2);
		margin-block: var(--s-3);
		padding: var(--s-3);
		border: 1px solid var(--line);
		border-radius: var(--r-md);
	}
	.band-rehearsal-title {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.band-rehearsal-order {
		margin: 0;
		padding-left: var(--s-5);
	}
	.band-rehearsal-order li {
		padding-block: var(--s-1);
	}
</style>
