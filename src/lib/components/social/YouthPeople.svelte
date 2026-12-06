<script lang="ts">
	// "Who can be recognised" on a youth post card (docs/REFERENCE.md "Social desk", youth account): the
	// approver picks people from the OK-to-post list, each a big checkbox row with the first name
	// and the list's reference. Approvers only; a youth creator never sees who is or is not on the
	// list. Someone picked whose entry has since ended shows a calm "No longer on the list" so
	// they can be taken off. Nobody recognisable? Pick no one and tick "People checked".
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button, Card } from '#lib/components/ui/index.js';

	let {
		people,
		busy,
		run
	}: {
		people: { id: string; firstName: string; linked: boolean; ended: boolean }[];
		busy: boolean;
		run: SubmitFunction;
	} = $props();

	let picked = $state<string[]>([]);
	$effect.pre(() => {
		picked = people.filter((p) => p.linked && !p.ended).map((p) => p.id);
	});
	const saved = $derived(people.filter((p) => p.linked && !p.ended).map((p) => p.id));
	const endedPicked = $derived(people.some((p) => p.linked && p.ended));
	const dirty = $derived(
		endedPicked || picked.length !== saved.length || picked.some((id) => !saved.includes(id))
	);
</script>

<Card title="Who can be recognised" titleId="sp-people" sem="social" level={2}>
	{#if people.length === 0}
		<p class="quiet">
			Nobody is on the OK to post list yet. <a href="/my/social/ok-list">Add someone</a> once their guardian's
			permission is on file, or keep faces out of shot.
		</p>
	{:else}
		<form method="POST" action="?/okPeople" use:enhance={run} class="stack">
			<fieldset>
				<legend class="quiet">
					Pick everyone whose face can be seen. Only people on the OK to post list can be picked.
				</legend>
				{#each people as p (p.id)}
					<label class="row" class:ended={p.ended}>
						{#if p.ended}
							<input type="checkbox" disabled />
						{:else}
							<input type="checkbox" name="ok" value={p.id} bind:group={picked} />
						{/if}
						<span class="who">
							<strong>{p.firstName}</strong>
							<span class="ref">{p.id}</span>
							{#if p.ended}<span class="gone">
									No longer on the list: save to take them off
								</span>{/if}
						</span>
					</label>
				{/each}
			</fieldset>
			<Button type="submit" {busy} full variant="secondary" icon="check" disabled={!dirty}>
				Save who is in it
			</Button>
		</form>
		<Button href="/my/social/ok-list" variant="quiet" size="sm" icon="arrow-right">
			Open the OK to post list
		</Button>
	{/if}
</Card>

<style>
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	fieldset {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	legend {
		margin-bottom: var(--s-2);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		cursor: pointer;
		transition: background var(--dur-swap) var(--ease-out);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:has(input:focus-visible) {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.row input {
		flex: none;
		width: 20px;
		height: 20px;
		margin: 0;
		accent-color: var(--acc);
	}
	.row.ended {
		cursor: default;
		background: var(--sf2);
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-h) var(--s-2);
		min-width: 0;
	}
	.ref {
		font-variant-numeric: tabular-nums;
		letter-spacing: var(--track-caps);
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.gone {
		flex-basis: 100%;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: reduce) {
		.row {
			transition: none;
		}
	}
</style>
