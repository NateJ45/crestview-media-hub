<script lang="ts">
	// What comes with "I can't" for a band seat or a choir Sunday (docs/REFERENCE.md "Band and choir: I
	// can't"): who could do it instead, a reason for the worship leaders, and one line that says who
	// will be told, before anything is sent. The inside of a form, used on the service page, My
	// Schedule and the band's own page; the form and its button belong to the page. The names are
	// read when it opens (`/worship-team/cover`); when they do not come it can still be sent.
	import { Field } from '#lib/components/ui/index.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import {
		REASON_MAX,
		TOLD,
		askKey,
		coverUrl,
		toldWords,
		type CantState,
		type CoverChoices,
		type WorshipAsk
	} from '#lib/cant-words.js';

	interface Item {
		ask: WorshipAsk;
		/** "Keys, Contemporary", or "Choir". */
		what: string;
	}
	let {
		id,
		items,
		heading = '',
		given = $bindable({ picks: {}, reason: '' })
	}: {
		/** Keeps field ids unique when more than one form is on the page. */
		id: string;
		items: Item[];
		/** Set when it follows a form's own part: the band's or choir's place as a block of its own. */
		heading?: string;
		given?: CantState;
	} = $props();

	let found = $state<Record<string, CoverChoices | 'failed'>>({});
	$effect(() => {
		for (const { ask } of items) {
			const k = askKey(ask);
			if (found[k]) continue;
			fetch(coverUrl(ask), { headers: { accept: 'application/json' } })
				.then(async (r) => {
					if (!r.ok) throw new Error(String(r.status));
					found[k] = (await r.json()) as CoverChoices;
				})
				.catch(() => (found[k] = 'failed'));
		}
	});
	const choices = (ask: WorshipAsk) => {
		const f = found[askKey(ask)];
		return f && f !== 'failed' ? f : null;
	};
	const band = $derived(items.some((i) => i.ask.kind === 'band'));
	const told = $derived(
		toldWords({
			band,
			picked: items.flatMap(({ ask }) => {
				const p = choices(ask)?.people.find((x) => x.key === given.picks[askKey(ask)]);
				return p ? [p.label] : [];
			}),
			asks: items.some(({ ask }) => choices(ask)?.asks)
		})
	);
</script>

<div class="cant" class:block={heading}>
	<input type="hidden" name="told" value={TOLD} />
	{#if heading}<h3>{heading}</h3>{/if}
	{#each items as { ask, what }, i (askKey(ask))}
		{@const k = askKey(ask)}
		{@const list = choices(ask)}
		{#if list?.people.length}
			<fieldset>
				<legend>Who could do it instead? <span class="quiet">(optional)</span></legend>
				{#if items.length > 1}<p class="quiet">{what}</p>{/if}
				<div class="chips">
					<div class:wide={list.people.length % 2 === 0}>
						<ChoiceChip
							shape="tile"
							type="radio"
							name={items.length > 1 ? `suggest_${i}` : 'suggest'}
							value=""
							label="No one in mind"
							checked={!given.picks[k]}
							onchange={() => (given.picks[k] = '')}
						/>
					</div>
					{#each list.people as p (p.key)}
						<div>
							<ChoiceChip
								shape="tile"
								type="radio"
								name={items.length > 1 ? `suggest_${i}` : 'suggest'}
								value={p.key}
								label={p.label}
								checked={given.picks[k] === p.key}
								onchange={() => (given.picks[k] = p.key)}
							/>
						</div>
					{/each}
				</div>
			</fieldset>
		{:else if found[k] === 'failed'}
			<p class="quiet">The list of who could do it did not load. You can still send this.</p>
		{:else if list}
			<p class="quiet">Nobody else is free for {what} that day.</p>
		{:else}
			<p class="quiet" role="status">Looking up who could do it</p>
		{/if}
	{/each}
	<Field
		type="textarea"
		rows={2}
		id="why-{id}"
		name="reason"
		label="Reason"
		optional
		max={REASON_MAX}
		hint={band
			? 'Only the worship leaders see this, in the hub and in their email. Nobody you suggest is told why.'
			: 'Only the worship leaders see this, in the hub. Nobody you suggest is told why.'}
		bind:value={given.reason}
	/>
	<p class="told" aria-live="polite">{told}</p>
</div>

<style>
	.cant {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.block {
		padding-top: var(--s-4);
		border-top: var(--ring-w-1) solid var(--ln);
	}
	h3 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	fieldset {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		margin-bottom: var(--s-2);
		font-weight: var(--w-semi);
	}
	p {
		margin: 0;
	}
	.quiet {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.told {
		color: var(--ink);
		line-height: var(--lh-body);
	}
	.chips {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-2);
	}
	.chips > div {
		display: flex;
		min-width: 0;
	}
	@media (min-width: 480px) {
		.chips {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.chips > .wide {
			grid-column: 1 / -1;
		}
	}
</style>
