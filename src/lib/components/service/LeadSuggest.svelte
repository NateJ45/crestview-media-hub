<script lang="ts">
	// "Suggest people (2 open)": one name per open place, each with a switch, and one button that
	// puts the switched-on ones on ("Put on 2 people"). The names are the hub's best fit for each
	// place (the draft helper's pick for AV and the band, the fill list's first for Creative), never
	// written until the button. The result is a banner on the page with Undo (PeopleTab).
	import { Button, Sheet, Switch } from '#lib/components/ui/index.js';
	import { putOnWords, type PutOn, type SuggestRow } from '#lib/service-lead.js';
	import type { PageTeam } from '#lib/service-page.js';
	import { postLead } from './lead-post.js';

	let {
		open = $bindable(false),
		team,
		title,
		rows,
		onput
	}: {
		open?: boolean;
		team: PageTeam;
		title: string;
		rows: SuggestRow[];
		/** The places that went in, for the page's Undo banner. */
		onput: (done: PutOn[], message: string) => void;
	} = $props();

	let on = $state<Record<string, boolean>>({});
	let busy = $state(false);
	let problem = $state('');
	const chosen = $derived(rows.filter((r) => on[r.seat.key] ?? true));
	const labelOf = (r: SuggestRow) =>
		r.seat.candidates.find((c) => c.name === r.seat.pick)?.label ?? r.seat.pick;

	async function put() {
		busy = true;
		problem = '';
		const picks = chosen.map((r) => ({
			rowId: r.seat.rowId,
			slot: r.seat.slot ?? '',
			person: r.seat.pick,
			band: r.seat.band
		}));
		const res = await postLead('suggest', { team, picks: JSON.stringify(picks) });
		busy = false;
		if (!res.ok) {
			problem = res.message;
			return;
		}
		const done = (res.data.suggested as { done?: PutOn[] } | undefined)?.done ?? [];
		open = false;
		on = {};
		onput(done, res.message);
	}
</script>

<Sheet bind:open {title} subtitle="Nothing is written until you press the button.">
	<ul class="rows">
		{#each rows as r (r.seat.key)}
			<li>
				<div class="what">
					<span class="job">{r.words}</span>
					<span class="name">{labelOf(r)}</span>
				</div>
				<Switch
					box
					label={`${labelOf(r)} for ${r.words}`}
					checked={on[r.seat.key] ?? true}
					onchange={(v) => (on[r.seat.key] = v)}
				/>
			</li>
		{/each}
	</ul>
	{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
	{#snippet footer()}
		<Button variant="primary" full disabled={busy || !chosen.length} onclick={put}>
			{putOnWords(chosen.length)}
		</Button>
	{/snippet}
</Sheet>

<style>
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--row-table);
		padding: var(--s-2) 0;
		border-top: 1px solid var(--ln);
	}
	.what {
		display: grid;
		min-width: 0;
	}
	.job {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.name {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.problem {
		margin: var(--s-3) 0 0;
		color: var(--bad);
		font-size: var(--t-sm);
	}
</style>
