<script lang="ts">
	// The field card's technique sections (docs/SHOOT-DAY-PLAN.md part 5): one pair of boxes per
	// tricky situation, a fixed set (never added or removed), so it is plain fields rather than a
	// ListEditor. `settings` is one "Setting: value" a line, `tips` one plain tip a line.
	import { Field } from '#lib/components/ui/index.js';
	import { SITUATION_FIELDS, type SituationItem } from '#lib/field-cards.js';
	import type { ListProblems } from './list-editor.js';
	import { situationLabel } from '#lib/shot-list.js';

	let {
		items = $bindable(),
		problems
	}: {
		items: SituationItem[];
		/** From the server, by situation key then field key. */
		problems?: ListProblems;
	} = $props();
</script>

<div class="stack">
	{#each items as sit (sit.id)}
		{@const bad = problems?.[sit.id]}
		<fieldset class="sit">
			<legend>{situationLabel(sit.id)}</legend>
			{#each SITUATION_FIELDS as fld (fld.key)}
				<Field
					label={fld.label}
					id={`fc-sit-${sit.id}-${fld.key}`}
					type="textarea"
					hint={fld.hint}
					max={fld.max}
					bind:value={sit[fld.key] as string}
					error={bad?.[fld.key]}
				/>
			{/each}
		</fieldset>
	{/each}
</div>

<style>
	.sit {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	.sit legend {
		padding: 0;
		margin-bottom: var(--s-2);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
</style>
