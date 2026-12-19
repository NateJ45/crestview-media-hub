<script lang="ts">
	// One person on one place, for a leader of that team, in the service page's panel: their answer,
	// when they were last asked, what else they are down for that day, and the two things a leader
	// does about it (change who it is, or take them off with an Undo). Their answer is shown, never
	// set: only the person answers for themselves.
	import { Button, StatusChip } from '#lib/components/ui/index.js';
	import type { LeadSeat } from '#lib/service-lead.js';
	import type { SeatMark } from '#lib/service-page.js';
	import { putInSeat } from './seat-write.js';

	let {
		seat,
		name,
		mark,
		askedAt = null,
		also = [],
		profile = '',
		onchange,
		ondone
	}: {
		seat: LeadSeat;
		/** The first name the page shows. */
		name: string;
		mark: SeatMark;
		/** When the team was asked today, while this person has not answered. */
		askedAt?: string | null;
		/** Their other places that day: "Sound, Traditional, 11:00 am". */
		also?: string[];
		/** Their page in People, when the viewer may open it. */
		profile?: string;
		onchange: () => void;
		ondone: () => void;
	} = $props();

	let busy = $state(false);
	let problem = $state('');
	async function takeOff() {
		busy = true;
		problem = '';
		const r = await putInSeat(seat, '', `${name} is off it now.`);
		busy = false;
		if (r.ok) ondone();
		else problem = r.message;
	}
</script>

<dl>
	<div>
		<dt>Answer</dt>
		<dd>
			<StatusChip
				state={mark === 'yes' ? 'state-confirmed' : 'state-not-yet'}
				label={mark === 'yes' ? 'Said yes' : 'Not answered yet'}
				variant="text"
			/>
			{#if askedAt && mark !== 'yes'}<span class="sub">Asked today at {askedAt}</span>{/if}
		</dd>
	</div>
	<div>
		<dt>Also that day</dt>
		<dd>
			{#each also as a (a)}<span>{a}</span>{:else}<span class="sub">Nothing else</span>{/each}
		</dd>
	</div>
</dl>
{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
<div class="acts">
	<Button variant="secondary" size="sm" onclick={onchange}>Change who it is</Button>
	<Button variant="danger" size="sm" {busy} onclick={takeOff}>Take off</Button>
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
