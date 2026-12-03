<script lang="ts">
	// Who could cover one open job, ranked, with the reason for each name and what putting them
	// in would mean ("Pat would then be on 3 Sundays this month"), so a coordinator decides at
	// the gap. "Ask" is the in-app request (nobody is emailed); "Put in" is the existing
	// fillNow action (`fillOpenSlot`: setSlot with expected ''). Used in the Needs-you row and in
	// the Schedule's week editor; both pages carry the same actions (gap-actions.ts). With the
	// hub setting on, "Ask in turn" asks the list one person at a time (InTurn shows it running).
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Badge, Button } from '#lib/components/ui/index.js';
	import { SLOT_INFO } from '#lib/admin-info.js';
	import type { GapSlot } from '#lib/server/admin-data.js';
	import { fmtAgo, fmtDay } from '../../../routes/(admin)/admin/format.js';
	import InTurn from './InTurn.svelte';

	let {
		gap,
		canEdit,
		now,
		showJob = true,
		lead = false,
		inTurn = false
	}: {
		gap: GapSlot;
		canEdit: boolean;
		now: number;
		showJob?: boolean;
		lead?: boolean;
		/** "Ask in turn" is switched on (hub setting). */
		inTurn?: boolean;
	} = $props();

	type C = GapSlot['candidates'][number];
	const info = $derived(SLOT_INFO[gap.slot]);
	const key = $derived(`${gap.id}:${gap.slot}`);
	let busy = $state(false);
	const opts = { toast: true, busy: (b: boolean) => (busy = b) };

	const open = $derived(
		gap.request && (gap.request.status === 'open' || gap.request.status === 'answering')
			? gap.request
			: null
	);
	const suggested = $derived(gap.decline?.suggested ?? '');
	const running = $derived(gap.cascade?.status === 'running' ? gap.cascade : null);
	const ended = $derived(gap.cascade && !running ? gap.cascade : null);
	const hoursLeft = (iso: string) => Math.max(0, Math.round((Date.parse(iso) - now) / 3_600_000));

	/** The reasons beside a name, most useful first. */
	function reasons(c: C): string[] {
		const out = [c.beside ? 'Still learning it, so someone trained beside them' : 'Trained'];
		out.push(c.standby ? 'standby that day' : 'free that day');
		if (c.backup) out.push('offers this service as a backup');
		out.push(c.lastServed ? `last served ${fmtDay(c.lastServed)}` : 'no Sunday in 12 weeks');
		if (c.offered)
			out.push(`offered to cover ${c.offered === 1 ? 'once' : `${c.offered} times`} lately`);
		if (gap.declined.includes(c.name)) out.push('said no to this one');
		return out;
	}
	const consequence = (c: C) =>
		`${c.name} would then be on ${c.monthAfter} ${c.monthAfter === 1 ? 'Sunday' : 'Sundays'} this month${
			c.monthMax ? ` (they said up to ${c.monthMax})` : ''
		}.`;
</script>

<div class="cover" data-gap={key}>
	{#if showJob}
		<p class="what">
			<Badge tone={info.tone as 'sound' | 'pp' | 'stream' | 'cam'} dot>{info.job}</Badge>
			<span>{info.service}, {fmtDay(gap.date)}</span>
		</p>
	{/if}

	{#if gap.decline && !suggested}
		<p class="sub">{gap.decline.person} can't make it. {fmtAgo(gap.decline.at, now)}</p>
	{/if}

	{#if running}
		<InTurn cascade={running} {canEdit} {now} {key} />
	{:else if open}
		<div class="asked">
			<p>
				Asked <strong>{open.asked}</strong>
				{fmtAgo(open.askedAt, now)}{open.askedBy ? ` (${open.askedBy})` : ''}. {hoursLeft(
					open.expiresAt
				)} hours left.
			</p>
			{#if canEdit}
				<form method="POST" action="?/withdraw" use:busyEnhance={opts}>
					<input type="hidden" name="request" value={open.id} />
					<input type="hidden" name="key" value={key} />
					<Button type="submit" size="sm" variant="secondary" {busy}>
						Take back the ask<span class="visually-hidden"> to {open.asked}</span>
					</Button>
				</form>
			{/if}
		</div>
	{:else}
		{#if suggested}
			<div class="who agreed">
				<div class="txt">
					<strong>{suggested}</strong>
					<span class="why">{gap.decline?.person} says {suggested} already said yes.</span>
				</div>
				{#if canEdit}
					<form method="POST" action="?/fillNow" use:busyEnhance={opts}>
						<input type="hidden" name="id" value={gap.id} />
						<input type="hidden" name="slot" value={gap.slot} />
						<input type="hidden" name="person" value={suggested} />
						<Button type="submit" size="sm" icon="check" {busy}>Put {suggested} in</Button>
					</form>
				{/if}
			</div>
		{/if}
		{#if ended && (ended.status === 'exhausted' || ended.status === 'stuck')}
			<p class="sub">Asked in turn: {ended.outcome}.</p>
		{/if}
		{#if canEdit && inTurn && gap.candidates.length}
			<form class="turn" method="POST" action="?/askInTurn" use:busyEnhance={opts}>
				<input type="hidden" name="id" value={gap.id} />
				<input type="hidden" name="slot" value={gap.slot} />
				<Button type="submit" size="sm" variant="secondary" icon="clock" {busy}>
					Ask in turn<span class="visually-hidden">, {info.job}, {info.service}</span>
				</Button>
				<span class="why">The hub asks them one at a time, best first, in the hub only.</span>
			</form>
		{/if}
		{#if gap.candidates.length}
			<ol class="people" aria-label="Who could cover, best first">
				{#each gap.candidates as c, i (c.name)}
					<li class="who">
						<div class="txt">
							<strong>{c.name}</strong>
							<span class="why">{reasons(c).join(' · ')}</span>
							<span class="then">{consequence(c)}</span>
						</div>
						{#if canEdit}
							<div class="act">
								<form method="POST" action="?/ask" use:busyEnhance={opts}>
									<input type="hidden" name="id" value={gap.id} />
									<input type="hidden" name="slot" value={gap.slot} />
									<input type="hidden" name="person" value={c.name} />
									<Button type="submit" size="sm" variant="secondary" {busy}>
										Ask<span class="visually-hidden"> {c.name}</span>
									</Button>
								</form>
								<form method="POST" action="?/fillNow" use:busyEnhance={opts}>
									<input type="hidden" name="id" value={gap.id} />
									<input type="hidden" name="slot" value={gap.slot} />
									<input type="hidden" name="person" value={c.name} />
									<Button
										type="submit"
										size="sm"
										variant={lead && i === 0 ? 'primary' : 'secondary'}
										icon="check"
										{busy}
									>
										Put in<span class="visually-hidden"> {c.name}</span>
									</Button>
								</form>
							</div>
						{/if}
					</li>
				{/each}
			</ol>
		{:else if !suggested}
			<p class="none">Nobody free and trained. Ask around, or train someone.</p>
		{/if}
	{/if}
</div>

<style>
	.cover {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	.what {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-weight: var(--w-semi);
	}
	.sub,
	.none {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.none {
		color: var(--warn);
		font-weight: var(--w-semi);
	}
	.people {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
		padding-block: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.who:first-child {
		border-top: 0;
	}
	.txt {
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		flex: 1 1 14rem;
		min-width: 0;
	}
	.why {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.then {
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.act {
		display: flex;
		gap: var(--s-2);
	}
	.act form,
	.asked form {
		display: contents;
	}
	.turn {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.asked {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
	}
	.asked p {
		margin: 0;
		color: var(--ink2);
	}
	.asked strong {
		color: var(--ink);
	}
</style>
