<script lang="ts">
	// One booth map plan for a leader: words and stage, "To check before ordering", what it does on the
	// map, and the two ends (Mark installed, Drop). Every write is its own form; nothing saves by typing.
	import { enhance } from '$app/forms';
	import Notice from '#lib/components/content/Notice.svelte';
	import { Button, Card, Field, ListRow } from '#lib/components/ui/index.js';
	import type { partsList } from '#lib/gear-cables.js';
	import PartsList from './PartsList.svelte';
	import {
		PICKABLE_STAGES,
		STAGE_WORDS,
		isOpenStage,
		type GearPlan,
		type PlanProblems
	} from '#lib/gear-plan.js';

	let {
		plan,
		room,
		parts,
		list,
		problems = {},
		message = ''
	}: {
		plan: GearPlan;
		room: string;
		parts: { planned: string[]; retiring: string[]; cables: number };
		list: ReturnType<typeof partsList>;
		problems?: PlanProblems;
		message?: string;
	} = $props();

	let name = $state('');
	let stage = $state('idea');
	let notes = $state('');
	let sheetUrl = $state('');
	let newCheck = $state('');
	$effect(() => {
		name = plan.name;
		stage = plan.stage;
		notes = plan.notes;
		sheetUrl = plan.sheetUrl;
	});
	const open = $derived(isOpenStage(plan.stage));
	const confirmEnd = (what: string) => (e: SubmitEvent) => {
		if (!confirm(what)) e.preventDefault();
	};
</script>

{#if message}<Notice>{message}</Notice>{/if}

<div class="grid">
	<Card title="The plan" figure={STAGE_WORDS[plan.stage]}>
		<form
			method="post"
			action="?/save"
			use:enhance={() =>
				async ({ update }) =>
					update({ reset: false })}
		>
			<input type="hidden" name="expected" value={plan.updatedAt} />
			<Field
				label="Name"
				id="plan-name"
				name="name"
				maxlength={80}
				bind:value={name}
				error={problems.name}
			/>
			{#if open}
				<Field
					label="Where is it?"
					id="plan-stage"
					name="stage"
					type="select"
					options={PICKABLE_STAGES.map((s) => ({ value: s, label: STAGE_WORDS[s] }))}
					bind:value={stage}
					error={problems.stage}
				/>
			{/if}
			<Field
				label="Notes"
				id="plan-notes"
				name="notes"
				type="textarea"
				rows={4}
				maxlength={1000}
				hint="Why, who agreed, what to watch for. No prices here."
				bind:value={notes}
				error={problems.notes}
				disabled={!open}
			/>
			<Field
				label="Shopping sheet"
				id="plan-sheet"
				name="sheetUrl"
				type="url"
				placeholder="https://"
				hint="A link to wherever the costs live. The hub keeps no prices."
				bind:value={sheetUrl}
				error={problems.sheetUrl}
				disabled={!open}
			/>
			{#if plan.sheetUrl}
				<p class="link">
					<a href={plan.sheetUrl} rel="noopener noreferrer" target="_blank">
						Open the shopping sheet
					</a>
				</p>
			{/if}
			{#if open}<Button type="submit">Save plan</Button>{/if}
		</form>
	</Card>

	<Card title="To check before ordering" figure="{plan.checksDone} of {plan.checks}" pad="flush">
		{#if plan.checkList.length}
			<ul class="ui-list">
				{#each plan.checkList as c (c.id)}
					<ListRow
						title={c.text}
						facts={[c.doneAt ? `Checked by ${c.doneBy || 'a leader'}` : 'Not yet']}
					>
						{#snippet trailing()}
							<span class="row">
								<form method="post" action="?/tick" use:enhance>
									<input type="hidden" name="id" value={c.id} />
									<input type="hidden" name="done" value={c.doneAt ? '0' : '1'} />
									<Button type="submit" variant="secondary" size="sm">
										{c.doneAt ? 'Untick' : 'Tick'}
									</Button>
								</form>
								<form method="post" action="?/removecheck" use:enhance>
									<input type="hidden" name="id" value={c.id} />
									<Button type="submit" variant="quiet" size="sm">Remove</Button>
								</form>
							</span>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		{/if}
		<form
			method="post"
			action="?/addcheck"
			use:enhance={() =>
				async ({ update }) => {
					await update();
					newCheck = '';
				}}
			class="add"
		>
			<Field
				label="Add a check"
				id="plan-check"
				name="text"
				maxlength={140}
				placeholder="For example: is there a spare input on the desk?"
				bind:value={newCheck}
				error={problems.check}
			/>
			<Button type="submit" variant="secondary" disabled={!newCheck.trim()}>Add</Button>
		</form>
	</Card>

	<Card title="On the map" figure={room}>
		<ul class="parts">
			<li>
				<strong>{parts.planned.length}</strong> to add{parts.planned.length
					? `: ${parts.planned.join(', ')}`
					: ''}
			</li>
			<li>
				<strong>{parts.retiring.length}</strong> to retire{parts.retiring.length
					? `: ${parts.retiring.join(', ')}`
					: ''}
			</li>
			<li>
				<strong>{parts.cables}</strong>
				{parts.cables === 1 ? 'cable' : 'cables'} planned or retiring
			</li>
		</ul>
		<div class="buttons">
			<Button href="/admin/gear/map/{plan.mapId}" variant="secondary">Edit the map</Button>
			<Button href="/my/gear/map/{plan.mapId}?plan={plan.id}" variant="secondary">
				See it on the map
			</Button>
			<Button href="/admin/gear/plans/{plan.id}/sheet" variant="secondary" icon="print">
				Plan sheet
			</Button>
		</div>
	</Card>

	<Card title="Parts list">
		<PartsList {list} />
		<div class="buttons">
			<Button href="/admin/gear/plans/{plan.id}/parts/csv" variant="secondary" size="sm" download>
				Download CSV
			</Button>
			<Button href="/admin/gear/plans/{plan.id}/sheet" variant="secondary" size="sm" icon="print">
				Print with the plan sheet
			</Button>
		</div>
	</Card>

	{#if open}
		<Card title="When it is done">
			<p class="note">
				Mark installed turns the planned parts into real ones, retires the old ones and adds a gear
				item for each new box. Drop leaves the map as it was.
			</p>
			<div class="buttons">
				<form
					method="post"
					action="?/install"
					use:enhance
					onsubmit={confirmEnd('Mark this plan installed? The map and the gear list change.')}
				>
					<Button type="submit">Mark installed</Button>
				</form>
				<form
					method="post"
					action="?/drop"
					use:enhance
					onsubmit={confirmEnd('Drop this plan? Its planned parts come off the map.')}
				>
					<Button type="submit" variant="secondary">Drop the plan</Button>
				</form>
			</div>
		</Card>
	{/if}
</div>

<style>
	.grid {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: minmax(0, 1fr);
	}
	@media (min-width: 1024px) {
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: start;
		}
	}
	form {
		display: grid;
		gap: var(--s-3);
	}
	.row {
		display: inline-flex;
		gap: var(--s-2);
	}
	/* In line with the check rows above it (they are padded --s-4). */
	.add {
		padding: var(--s-3) var(--s-4) var(--s-4);
	}
	.parts {
		display: grid;
		gap: var(--s-2);
		margin: 0 0 var(--s-3);
		padding: 0;
		list-style: none;
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.note {
		margin: 0 0 var(--s-3);
		color: var(--ink-2);
	}
	.link {
		margin: 0;
	}
</style>
