<script lang="ts">
	import { serviceName } from '#lib/catalog.js';
	import { scheduleWeek } from '#lib/schedule-link.js';
	// Who could cover one open job, ranked, with the reason for each name and what putting them
	// in would mean ("Pat would then be on 3 Sundays this month"), so a leader decides at the
	// gap. "Ask" is the in-app request (nobody is emailed; Undo takes it back); "Put in" is the
	// existing fillNow action (`fillOpenSlot`: setSlot with expected ''). People who offered
	// ("I can do this") come first, with "Put Pat in" through `acceptOffer` (so their offer is
	// marked accepted and For you tells them): never fillNow for an offerer. One job at a time:
	// while any form here is out, every button waits. Used as the gap decision in Needs you
	// (`sheet`: the foot actions go to the sheet's footer through `actions`) and in the
	// Schedule's week editor; both pages carry the same actions (gap-actions.ts). With the hub
	// setting on, "Ask in turn" asks the list one person at a time (InTurn shows it running).
	import type { ActionResult } from '$app/forms';
	import { busyEnhance, postAction, toastFor } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { Badge, Button } from '#lib/components/ui/index.js';
	import type { Action } from '#lib/components/ui/action.js';
	import { SLOT_INFO } from '#lib/admin-info.js';
	import { suggestedWords } from '#lib/cant-words.js';
	import type { GapSlot } from '#lib/server/admin-data.js';
	import type { AdminOffer } from '#lib/server/slot-offers.js';
	import { fmtAgo, fmtDay } from '../../../routes/(admin)/admin/format.js';
	import { expand } from '#lib/motion.js';
	import InTurn from './InTurn.svelte';

	let {
		gap,
		canEdit,
		now,
		showJob = true,
		lead = false,
		inTurn = false,
		offers = [],
		sheet = false,
		actions = $bindable([]),
		ondone,
		onfilled,
		freeInPicker = false
	}: {
		/** The Schedule desk's picker above already lists someone trained and free: then an empty
		 *  cover list says nothing, rather than a red "Nobody free and trained" over that list
		 *  (flow audit 2026-12-11). The two lists differ while who is on the Creative team is
		 *  settled elsewhere. */
		freeInPicker?: boolean;
		gap: GapSlot;
		canEdit: boolean;
		now: number;
		showJob?: boolean;
		lead?: boolean;
		/** "Ask in turn" is switched on (hub setting). */
		inTurn?: boolean;
		/** Open "I can do this" offers for this job. */
		offers?: AdminOffer[];
		/** Drawn as a decision (a sheet or the pane): the foot actions are handed to `actions`. */
		sheet?: boolean;
		/** The foot actions for the sheet's footer ("Ask in turn", "Open in the Schedule"). */
		actions?: Action[];
		/** Something here was settled (the job filled, an ask sent or taken back). */
		ondone?: (what: 'filled' | 'asked' | 'changed') => void;
		/** The name the Sheet just accepted into this job. */
		onfilled?: (person: string) => void;
	} = $props();

	type C = GapSlot['candidates'][number];
	const info = $derived(SLOT_INFO[gap.slot]);
	const key = $derived(`${gap.id}:${gap.slot}`);
	const uid = $props.id();
	let busy = $state(false);
	/** The server's words when it refuses: under the buttons, and the row stays. */
	let problem = $state('');
	const setBusy = (b: boolean) => (busy = b);

	/** One answer for every form here: a refusal stays on the page, a success says what happened. */
	function settle(
		what: 'filled' | 'asked' | 'changed',
		words?: () => string,
		undoOf?: () => (() => Promise<void>) | undefined
	) {
		return {
			busy: setBusy,
			after: (result: ActionResult) => {
				const t = toastFor(result);
				if (result.type === 'success') {
					problem = '';
					// Read before the parent closes this: the page has the new ask by now.
					const undo = undoOf?.();
					// Filled: whether the person hears of it, and how, is the server's own sentence (told.ts).
					const told = String(result.data?.told ?? '');
					const message = [words?.() ?? t?.message ?? 'Done.', told].filter(Boolean).join(' ');
					ondone?.(what);
					toast.show({ message, tone: 'ok', undo });
				} else {
					problem = t?.message ?? 'That did not go through. Please try again.';
					if (!sheet) toast.show({ message: problem, tone: 'error' });
				}
			}
		};
	}
	const day = $derived(fmtDay(gap.date).replace(/^\w+, /, ''));
	const onRota = (name: string) => () => {
		// The page shows the name at once: the Sheet's copy takes a few seconds to come back.
		onfilled?.(name);
		return `${name} is on ${info.job}, ${day}.`;
	};
	/** Undo for an ask: take back the ask that is now open on this job. */
	const takeBack = () => {
		const id = gap.request?.status === 'open' ? gap.request.id : '';
		const k = key;
		return id ? () => postAction('?/withdraw', { request: id, key: k }) : undefined;
	};

	const open = $derived(
		gap.request && (gap.request.status === 'open' || gap.request.status === 'answering')
			? gap.request
			: null
	);
	const suggested = $derived(gap.decline?.suggested ?? '');
	/** Where the hub's own ask to the person suggested stands (suggested-asks.ts). */
	const suggestLine = $derived.by(() => {
		if (!gap.decline) return '';
		const words = `${suggestedWords(gap.decline)}.`;
		if (!gap.decline.told) return words;
		const r = gap.request?.asked === suggested ? gap.request : null;
		if (!r || r.outcome === 'Not asked') return `${words} The hub has not asked them.`;
		return `${words} ${
			r.status === 'no'
				? 'They said no.'
				: r.status === 'expired'
					? 'They were asked and did not answer.'
					: 'They have been asked.'
		}`;
	});
	const running = $derived(gap.cascade?.status === 'running' ? gap.cascade : null);
	const ended = $derived(gap.cascade && !running ? gap.cascade : null);
	const hoursLeft = (iso: string) => Math.max(0, Math.round((Date.parse(iso) - now) / 3_600_000));
	const offered = $derived(offers.filter((o) => o.status === 'open'));
	// Offerers are in the block above, never twice.
	const people = $derived(
		gap.candidates.filter((c) => !offered.some((o) => o.person === c.name) && c.name !== suggested)
	);
	const SHOWN = 4;
	let all = $state(false);
	let asking = $state(false);
	const shown = $derived(all ? people : people.slice(0, SHOWN));
	const canTurn = $derived(canEdit && inTurn && !running && !open && gap.candidates.length > 0);

	$effect(() => {
		if (!sheet) return;
		actions = [
			...(canTurn
				? [
						{
							label: 'Ask in turn',
							icon: 'clock' as const,
							type: 'submit' as const,
							form: `${uid}-turn`,
							busy
						}
					]
				: []),
			{ label: 'Open in the Schedule', href: scheduleWeek(gap.date) }
		];
	});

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
			<span>{gap.place ?? serviceName(info.service)}, {fmtDay(gap.date)}</span>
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
				{fmtAgo(open.askedAt, now)}{open.suggestedBy
					? `, suggested by ${open.suggestedBy}`
					: open.askedBy
						? ` (${open.askedBy})`
						: ''}. {hoursLeft(open.expiresAt)} hours left.
			</p>
			{#if canEdit}
				<form method="POST" action="?/withdraw" use:busyEnhance={settle('changed')}>
					<input type="hidden" name="request" value={open.id} />
					<input type="hidden" name="key" value={key} />
					<Button type="submit" size="sm" variant="secondary" {busy}>
						Take back the ask<span class="visually-hidden"> to {open.asked}</span>
					</Button>
				</form>
			{/if}
		</div>
	{:else}
		{#if offered.length}
			<div class="block" role="group" aria-label="Offered">
				<h4>Offered</h4>
				{#each offered as o, i (o.id)}
					<div class="who">
						<div class="txt">
							<strong>{o.person}</strong>
							<span class="why">
								Offered {fmtAgo(o.createdAt, now).toLowerCase()}. Nobody was emailed.
							</span>
						</div>
						{#if canEdit}
							<form
								method="POST"
								action="?/acceptOffer"
								use:busyEnhance={settle('filled', onRota(o.person))}
							>
								<input type="hidden" name="offer" value={o.id} />
								<Button
									type="submit"
									size="sm"
									variant={i === 0 ? 'primary' : 'secondary'}
									icon="check"
									disabled={busy}
								>
									Put {o.person} in
								</Button>
							</form>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
		{#if suggested}
			<div class="who agreed">
				<div class="txt">
					<strong>{suggested}</strong>
					<span class="why">{suggestLine}</span>
				</div>
				{#if canEdit}
					<form
						method="POST"
						action="?/fillNow"
						use:busyEnhance={settle('filled', onRota(suggested))}
					>
						<input type="hidden" name="id" value={gap.id} />
						<input type="hidden" name="slot" value={gap.slot} />
						<input type="hidden" name="person" value={suggested} />
						<Button type="submit" size="sm" icon="check" disabled={busy}>Put {suggested} in</Button>
					</form>
				{/if}
			</div>
		{/if}
		{#if ended && (ended.status === 'exhausted' || ended.status === 'stuck')}
			<p class="sub">Asked in turn: {ended.outcome}.</p>
		{/if}
		{#if canTurn}
			<form
				id="{uid}-turn"
				class="turn"
				class:foot={sheet}
				method="POST"
				action="?/askInTurn"
				use:busyEnhance={settle('asked')}
			>
				<input type="hidden" name="id" value={gap.id} />
				<input type="hidden" name="slot" value={gap.slot} />
				{#if !sheet}
					<Button type="submit" size="sm" variant="secondary" icon="clock" disabled={busy}>
						Ask in turn<span class="visually-hidden">
							, {info.job}, {gap.place ?? serviceName(info.service)}
						</span>
					</Button>
					<span class="why">The hub asks them one at a time, best first, in the hub only.</span>
				{/if}
			</form>
		{/if}
		{#if people.length}
			{#if canEdit}
				<p class="sub">
					Ask sends a request in the hub. They have 48 hours to answer. Nobody is emailed.
				</p>
			{/if}
			<ol class="people" aria-label="Who could cover, best first">
				{#each shown as c, i (c.name)}
					<li class="who">
						<div class="txt">
							<strong>{c.name}</strong>
							<span class="why">{reasons(c).join(' · ')}</span>
							<span class="then">{consequence(c)}</span>
						</div>
						{#if canEdit}
							<div class="act">
								<form
									method="POST"
									action="?/ask"
									use:busyEnhance={settle(
										'asked',
										() => `Asked ${c.name}. Nobody was emailed.`,
										takeBack
									)}
								>
									<input type="hidden" name="id" value={gap.id} />
									<input type="hidden" name="slot" value={gap.slot} />
									<input type="hidden" name="person" value={c.name} />
									<Button type="submit" size="sm" variant="secondary" disabled={busy}>
										Ask<span class="visually-hidden"> {c.name}</span>
									</Button>
								</form>
								<form
									method="POST"
									action="?/fillNow"
									use:busyEnhance={settle('filled', onRota(c.name))}
								>
									<input type="hidden" name="id" value={gap.id} />
									<input type="hidden" name="slot" value={gap.slot} />
									<input type="hidden" name="person" value={c.name} />
									<Button
										type="submit"
										size="sm"
										variant={lead && i === 0 && !offered.length && !suggested
											? 'primary'
											: 'secondary'}
										icon="check"
										disabled={busy}
									>
										Put in<span class="visually-hidden"> {c.name}</span>
									</Button>
								</form>
							</div>
						{/if}
					</li>
				{/each}
			</ol>
			{#if people.length > SHOWN && !all}
				<p class="morep">
					<Button size="sm" variant="quiet" onclick={() => (all = true)}>
						Show {people.length - SHOWN} more<span class="visually-hidden">
							people who could cover
						</span>
					</Button>
				</p>
			{/if}
		{:else if !suggested && !offered.length && !freeInPicker}
			{@const team = gap.teamFree ?? []}
			<p class="none">Nobody free and trained. Ask around, or train someone.</p>
			{#if canEdit && team.length && !open}
				<p class="morep">
					<Button
						size="sm"
						variant="secondary"
						aria-expanded={asking}
						onclick={() => (asking = !asking)}
					>
						Ask the team
					</Button>
				</p>
				{#if asking}
					<div transition:expand>
						<p class="sub">
							Free that day, not trained for it yet. Ask sends a request in the hub; nobody is
							emailed.
						</p>
						<ul class="people" aria-label="Creative team free that day">
							{#each team as name (name)}
								<li class="who">
									<div class="txt"><strong>{name}</strong></div>
									<div class="act">
										<form
											method="POST"
											action="?/ask"
											use:busyEnhance={settle(
												'asked',
												() => `Asked ${name}. Nobody was emailed.`,
												takeBack
											)}
										>
											<input type="hidden" name="id" value={gap.id} />
											<input type="hidden" name="slot" value={gap.slot} />
											<input type="hidden" name="person" value={name} />
											<Button type="submit" size="sm" variant="secondary" disabled={busy}>
												Ask<span class="visually-hidden"> {name}</span>
											</Button>
										</form>
									</div>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
			{/if}
		{/if}
	{/if}
	{#if problem && sheet}
		<p class="problem" role="alert">{problem}</p>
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
	.block {
		display: flex;
		flex-direction: column;
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	h4 {
		margin: var(--s-2) 0 0;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink2);
	}
	.block .who {
		border-top: 0;
	}
	.block .who + .who {
		border-top: 1px solid var(--ln);
	}
	.turn.foot {
		display: none;
	}
	.morep {
		margin: 0;
	}
	.problem {
		margin: 0;
		color: var(--warn);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	/* Ask and Put in are a thumb's size on a phone. */
	@media (pointer: coarse) {
		.act,
		.block,
		.agreed,
		.asked {
			--btn-h-sm: var(--btn-h);
		}
	}
</style>
