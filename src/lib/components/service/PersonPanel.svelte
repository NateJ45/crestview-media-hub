<script lang="ts">
	// One person on one place, for a leader of that team, in the service page's panel: their answer (and,
	// while there is none, "Remind Riley", once a day, with how they hear), what else they are down for
	// that day, and the two things a leader does about it (change who it is, or take them off with an
	// Undo). Their answer is theirs; a leader may write down one they were told (`RecordAnswer`), which
	// always says who recorded it. Also for somebody who said they can't, with the reason and the name
	// they gave the worship leaders. "To check" comes first, where there is anything: the same words as
	// under their name on the page.
	import { Button, StatusChip } from '#lib/components/ui/index.js';
	import { hearWords, type LeadSeat } from '#lib/service-lead.js';
	import { shortDay } from '#lib/search/dates.js';
	import type { SeatMark } from '#lib/service-page.js';
	import { isDesk } from '#lib/team-pick.js';
	import RecordAnswer from './RecordAnswer.svelte';
	import { remind } from './remind.js';
	import { putInSeat } from './seat-write.js';

	let {
		seat,
		name,
		mark,
		cant = false,
		reminded = null,
		also = [],
		profile = '',
		path,
		onchange,
		ondone
	}: {
		seat: LeadSeat;
		/** The first name the page shows. */
		name: string;
		mark: SeatMark;
		/** They said they can't: the place is open, or still theirs on the band. */
		cant?: boolean;
		/** When they were reminded today ('' not yet); null where nobody can be (a day that is over). */
		reminded?: string | null;
		/** Their other places that day: "Sound, Traditional, 11:00 am". */
		also?: string[];
		/** Their page in People, when the viewer may open it. */
		profile?: string;
		/** The service page the writes go to, when this is opened from another page (Many weeks). */
		path?: string;
		onchange: () => void;
		ondone: () => void;
	} = $props();

	const answer = $derived(cant ? 'no' : mark === 'yes' ? 'yes' : '');
	const record = $derived(seat.record);
	const recordFields = $derived<Record<string, string>>(
		seat.band
			? {
					serviceKey: seat.band.serviceKey,
					positionId: seat.band.positionId,
					seat: String(seat.band.seat),
					person: seat.answers ?? ''
				}
			: { id: seat.rowId, slot: seat.slot ?? '', person: seat.answers ?? '' }
	);
	let busy = $state<'' | 'off' | 'remind'>('');
	let problem = $state('');
	async function run(what: 'off' | 'remind') {
		busy = what;
		problem = '';
		const r =
			what === 'off'
				? await putInSeat(seat, '', `${name} is off it now.`, path)
				: await remind(seat, [{ name: seat.person, label: name }], path);
		busy = '';
		if (r.ok) ondone();
		else problem = r.message;
	}
</script>

<dl>
	{#if seat.check?.length}
		<div>
			<dt>To check</dt>
			{#each seat.check as why (why)}
				<dd><StatusChip state="state-check" label={why} variant="text" /></dd>
			{/each}
		</div>
	{/if}
	<div>
		<dt>Answer</dt>
		<dd>
			<StatusChip
				state={cant ? 'state-cant' : mark === 'yes' ? 'state-confirmed' : 'state-not-yet'}
				label={cant ? "Can't make it" : mark === 'yes' ? 'Said yes' : 'Not answered yet'}
				variant="text"
			/>
			{#if reminded !== null && !answer}
				{#if reminded}
					<span class="sub">Reminded today at {reminded}</span>
				{:else}
					<span class="remind">
						<Button
							variant="secondary"
							size="sm"
							disabled={!!busy}
							busy={busy === 'remind'}
							onclick={() => run('remind')}
						>
							Remind {name}
						</Button>
					</span>
					<span class="sub">{hearWords(shortDay(seat.rowId.slice(0, 10)), name)}</span>
				{/if}
			{/if}
			{#if seat.answers && record}
				<RecordAnswer
					{name}
					{answer}
					kind={seat.band ? 'band' : isDesk(seat.team) ? 'rota' : 'own'}
					fields={recordFields}
					info={record}
					{path}
					{ondone}
				/>
			{/if}
		</dd>
	</div>
	{#if seat.onShoot}
		<div>
			<dt>On the shoot</dt>
			<dd>{seat.onShoot}</dd>
		</div>
	{/if}
	{#if cant && record?.reason}
		<div>
			<dt>Reason, for the worship leaders only</dt>
			<dd>{record.reason}</dd>
		</div>
	{/if}
	{#if cant && record?.suggested}
		<div>
			<dt>They suggested</dt>
			<dd>{record.suggested}</dd>
		</div>
	{/if}
	<div>
		<dt>Also that day</dt>
		<dd>
			{#each also as a (a)}<span>{a}</span>{:else}<span class="sub">Nothing else</span>{/each}
		</dd>
	</div>
</dl>
{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
<div class="acts">
	<Button variant="secondary" size="sm" onclick={onchange}>
		{seat.person ? 'Change who it is' : 'Fill this place'}
	</Button>
	{#if seat.person}
		<Button
			variant="danger"
			size="sm"
			disabled={!!busy}
			busy={busy === 'off'}
			onclick={() => run('off')}
		>
			Take off
		</Button>
	{/if}
	{#if profile}<a href={profile}>{name} in People</a>{/if}
</div>

<style>
	dl {
		display: grid;
		gap: var(--s-3);
		margin: 0;
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	dd {
		display: grid;
		justify-items: start;
		margin: 0;
	}
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.remind {
		margin-block: var(--s-2) var(--s-1);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin-top: var(--s-4);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.acts a {
		padding-block: var(--s-2);
		color: var(--acc);
		font-size: var(--t-sm);
	}
	.problem {
		margin: var(--s-3) 0 0;
		color: var(--bad);
		font-size: var(--t-sm);
	}
</style>
