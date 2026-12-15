<script lang="ts">
	// The Fill panel for one place (docs/SERVICE-PAGE-PLAN.md section 5): "Camera, Contemporary,
	// 9:00 am", then the people who are free and trained, longest since they last served first,
	// each with Ask and Put on, and under them, folded, everyone else on the team and why they are
	// not suggested. The same panel changes or clears a filled place. Every button posts an action
	// that already exists (`fillNow`, `slot`, `ask`, `withdraw`, `bandSlot`; a place of a team added
	// in the hub takes `slot` for all of it and has no Ask), with the person the
	// page saw as `expected`, so a place filled meanwhile is refused in words, never overwritten.
	// A success closes the panel and says what happened, with an Undo that is the same write back.
	import { Button, Sheet } from '#lib/components/ui/index.js';
	import { toast } from '#lib/toast.svelte.js';
	import type { LeadSeat } from '#lib/service-lead.js';
	import { postLead } from './lead-post.js';

	let {
		open = $bindable(false),
		seat,
		title,
		who,
		path
	}: {
		open?: boolean;
		seat: LeadSeat | null;
		/** "Camera, Contemporary, 9:00 am". */
		title: string;
		/** The first name the page shows for whoever holds the place now. */
		who: string;
		/** The service page the writes go to, when this is opened from another page (Many weeks). */
		path?: string;
	} = $props();

	let busy = $state(false);
	let problem = $state('');

	/** The fields of a write that puts `person` in the place (expected: who is there now). */
	function fields(s: LeadSeat, person: string, expected: string): [string, Record<string, string>] {
		if (s.band)
			return [
				'bandSlot',
				{
					serviceKey: s.band.serviceKey,
					positionId: s.band.positionId,
					seat: String(s.band.seat),
					person,
					expected,
					version: String(s.band.version)
				}
			];
		return expected === '' && person !== '' && !s.own
			? ['fillNow', { id: s.rowId, slot: s.slot!, person }]
			: ['slot', { id: s.rowId, slot: s.slot!, value: person, expected }];
	}

	async function write(s: LeadSeat, person: string, said: string) {
		busy = true;
		problem = '';
		const was = s.person;
		const [name, f] = fields(s, person, was);
		const r = await postLead(name, f, path);
		busy = false;
		if (!r.ok) {
			problem = r.message;
			return;
		}
		open = false;
		toast.show({
			message: said,
			tone: 'ok',
			// Undo is the same write the other way round, so it refuses if the place moved on.
			undo: async () => {
				const u = s.band
					? await postLead(
							'bandSlot',
							{
								serviceKey: s.band.serviceKey,
								positionId: s.band.positionId,
								seat: String(s.band.seat),
								person: was,
								expected: person,
								undo: '1'
							},
							path
						)
					: await postLead(
							'slot',
							{ id: s.rowId, slot: s.slot!, value: was, expected: person },
							path
						);
				if (!u.ok) throw new Error(u.message);
			}
		});
	}

	async function ask(s: LeadSeat, person: string) {
		busy = true;
		problem = '';
		const r = await postLead('ask', { id: s.rowId, slot: s.slot!, person }, path);
		busy = false;
		if (!r.ok) problem = r.message;
		else {
			open = false;
			toast.show({ message: r.message || `Asked ${person}.`, tone: 'ok' });
		}
	}

	async function withdraw(s: LeadSeat) {
		if (!s.ask) return;
		busy = true;
		problem = '';
		const r = await postLead('withdraw', { request: s.ask.id, key: s.key }, path);
		busy = false;
		if (!r.ok) problem = r.message;
		else open = false;
	}
</script>

<Sheet bind:open {title} subtitle={seat?.person ? `Now: ${who}` : 'Nobody yet'}>
	{#if seat}
		<div class="fill">
			{#if seat.ask}
				<p class="asked">
					Asked {seat.ask.asked}. Waiting for an answer.
					{#if seat.slot}
						<Button variant="quiet" size="sm" disabled={busy} onclick={() => withdraw(seat)}>
							Take back the ask
						</Button>
					{/if}
				</p>
			{/if}

			<h3 class="head">{seat.band ? 'Who plays this' : 'Free and trained'}</h3>
			{#if seat.candidates.length}
				<ul class="people">
					{#each seat.candidates as c (c.name)}
						<li>
							<div class="who">
								<span class="name">{c.label}</span>
								<span class="why">{[...c.why, ...c.warnings].join(', ')}</span>
							</div>
							<div class="acts">
								{#if seat.slot && !seat.own && !seat.person && seat.ask?.asked !== c.name}
									<Button
										variant="quiet"
										size="sm"
										disabled={busy}
										onclick={() => ask(seat, c.name)}
									>
										Ask
									</Button>
								{/if}
								<Button
									variant="secondary"
									size="sm"
									disabled={busy}
									onclick={() => write(seat, c.name, `${c.label} is on it now.`)}
								>
									Put on
								</Button>
							</div>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="none">Nobody free is suggested for this place.</p>
			{/if}

			{#if problem}<p class="problem" role="alert">{problem}</p>{/if}

			{#if seat.others.length}
				<details class="others">
					<summary>
						{seat.own ? 'Also trained' : 'Everyone else on the team'} ({seat.others.length})
					</summary>
					<ul class="people quiet">
						{#each seat.others as o (o.name)}
							<li>
								<div class="who">
									<span class="name">{o.label}</span>
									<span class="why">{o.why}</span>
								</div>
								<div class="acts">
									<Button
										variant="quiet"
										size="sm"
										disabled={busy}
										onclick={() => write(seat, o.name, `${o.label} is on it now.`)}
									>
										Put on anyway
									</Button>
								</div>
							</li>
						{/each}
					</ul>
				</details>
			{/if}

			{#if seat.person}
				<div class="clear">
					<Button
						variant="danger"
						size="sm"
						disabled={busy}
						onclick={() => write(seat, '', 'Place left open.')}
					>
						Leave this place open
					</Button>
				</div>
			{/if}
		</div>
	{/if}
</Sheet>

<style>
	.fill {
		display: grid;
		gap: var(--s-3);
	}
	.head {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.people {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.people li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--row-table);
		padding: var(--s-2) 0;
		border-top: 1px solid var(--ln);
	}
	.who {
		display: grid;
		min-width: 0;
	}
	.name {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.why {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.acts {
		display: flex;
		flex-shrink: 0;
		gap: var(--s-1);
	}
	.none,
	.asked {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-base);
	}
	.problem {
		margin: 0;
		color: var(--bad);
		font-size: var(--t-sm);
	}
	.others summary {
		min-height: var(--row-table);
		display: flex;
		align-items: center;
		cursor: pointer;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.quiet .name {
		font-weight: var(--w-regular);
	}
	.clear {
		padding-top: var(--s-2);
		border-top: 1px solid var(--ln);
	}
</style>
