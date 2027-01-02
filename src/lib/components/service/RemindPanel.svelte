<script lang="ts">
	// "3 waiting" on a team's card, for its leader, in the page's side panel: everybody of that team who
	// has not answered for the day, each ticked and each free to leave out, and one button that says how
	// many it reminds, with what they get above it. People are reminded once a day: somebody who was
	// already is shown with the time, and not offered. DESIGN.md "Reminding people".
	import { Button } from '#lib/components/ui/index.js';
	import { hearWords, remindWords, type RemindRow } from '#lib/service-lead.js';
	import { shortDay } from '#lib/search/dates.js';
	import PanelFoot from './PanelFoot.svelte';
	import { remind } from './remind.js';

	let {
		rows,
		at,
		ondone
	}: {
		rows: RemindRow[];
		/** The date's row on the schedule, and the team. */
		at: { rowId: string; team: string };
		ondone: () => void;
	} = $props();

	let out = $state<Record<string, boolean>>({});
	let busy = $state(false);
	let problem = $state('');
	const free = $derived(rows.filter((r) => !r.at));
	const going = $derived(free.filter((r) => !out[r.name]));
	const names = $derived(going.map((r) => r.label));

	async function send() {
		busy = true;
		problem = '';
		const r = await remind(at, going);
		busy = false;
		if (r.ok) ondone();
		else problem = r.message;
	}
</script>

{#snippet words(r: RemindRow)}
	<span class="who">
		<span class="name">{r.label}</span>
		<span class="sub">{r.jobs.join(' and ')}</span>
	</span>
{/snippet}

{#if rows.length}
	<ul>
		{#each rows as r (r.name)}
			<li>
				{#if r.at}
					{@render words(r)}
					<span class="sub">Reminded at {r.at}</span>
				{:else}
					<label>
						<input
							type="checkbox"
							disabled={busy}
							bind:checked={() => !out[r.name], (on) => (out[r.name] = !on)}
						/>
						{@render words(r)}
					</label>
				{/if}
			</li>
		{/each}
	</ul>
{:else}
	<p>Everyone has answered.</p>
{/if}
{#if rows.length && !free.length}
	<p class="sub">People can be reminded once a day.</p>
{/if}
{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
{#if free.length}
	<PanelFoot note={hearWords(shortDay(at.rowId.slice(0, 10)), names.length === 1 ? names[0] : '')}>
		<Button variant="quiet" disabled={busy} onclick={ondone}>Cancel</Button>
		<Button variant="primary" {busy} disabled={!going.length} onclick={send}>
			{names.length ? remindWords(names) : 'Nobody is ticked'}
		</Button>
	</PanelFoot>
{/if}

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--row-table);
		padding: var(--s-1) 0;
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	label {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
		min-height: var(--btn-h);
		cursor: pointer;
	}
	input {
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		margin: 0;
		accent-color: var(--btn);
	}
	.who {
		display: grid;
		min-width: 0;
	}
	.name {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	p {
		margin: 0;
	}
	p.sub {
		margin-top: var(--s-3);
	}
	.problem {
		margin-top: var(--s-3);
		color: var(--bad);
		font-size: var(--t-sm);
	}
</style>
