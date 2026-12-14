<script lang="ts">
	// "Your next Sundays" on /my, grouped by what is left to do: Pending (you hold a job and have
	// not said yet), Confirmed, and Standby and away (nothing to answer). Each group has a count.
	// A pending row carries a quiet "Confirm" in the row itself, so the ticket's filled "I'll be
	// there" stays the one strong button (the same answer as the lead's, shared
	// through `Answers`, D1 only); tapping the rest of the row opens that Sunday's details in a
	// bottom sheet on phones (a dialog on wide screens): every job's time and room, the note and
	// that Sunday's actions. The date shows once (the tile is the date; the button's name says
	// it in words) and standby is the title, never a chip as well.
	import { serviceName, jobName } from '#lib/catalog.js';
	import { busyEnhance, postAction } from '#lib/forms/enhance.js';
	import {
		Badge,
		Button,
		ConfirmSheet,
		JobCell,
		ListRow,
		Sheet,
		StatusChip,
		StatusMark
	} from '#lib/components/ui/index.js';
	import { toast } from '#lib/toast.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import { appear } from '#lib/motion.js';
	import { dayDate, longDate, withAmPm } from '#lib/team.js';
	// A time stays whole ("11:00 am" never splits across lines).
	const nbTime = (t: string) => withAmPm(t).replace(/ /g, ' ');
	import type { HandedBack, SundayCard } from '#lib/server/team-sundays.js';
	import type { Answers } from './answers.svelte.js';
	import DateTile from './DateTile.svelte';
	import { bandDays, type BandSeatIn } from '#lib/coming-up.js';

	let {
		sundays,
		handed = [],
		band = [],
		answers,
		oncant
	}: {
		sundays: SundayCard[];
		/** Jobs you told us you can't make ("Handed back"): the last group, nothing to answer. */
		handed?: HandedBack[];
		/** The person's band seats (flow audit package 5): one row a day beside the AV ones. */
		band?: BandSeatIn[];
		answers: Answers;
		/** Open the "I can't make it" sheet for a Sunday. */
		oncant: (c: SundayCard) => void;
	} = $props();

	const yes = (c: SundayCard) => answers.isYes(c.id, c.confirmed);
	const holds = (c: SundayCard) => c.jobs.length > 0 && !c.away;
	// A band seat still to confirm is Pending like an AV job with no yes; a confirmed one is
	// Confirmed. Each band row is a link to the band page, where the answer is given.
	const days = $derived(bandDays(band));
	const groups = $derived(
		[
			{
				key: 'pending',
				title: 'Pending',
				rows: sundays.filter((c) => holds(c) && !yes(c)),
				seats: days.filter((d) => d.toAnswer)
			},
			{
				key: 'confirmed',
				title: 'Confirmed',
				rows: sundays.filter((c) => holds(c) && yes(c)),
				seats: days.filter((d) => !d.toAnswer)
			},
			{
				key: 'other',
				title: 'Standby and away',
				rows: sundays.filter((c) => !holds(c)),
				seats: []
			}
		].filter((g) => g.rows.length || g.seats.length)
	);

	const uid = $props.id();
	let openId = $state<string | null>(null);
	const card = $derived(sundays.find((c) => c.id === openId) ?? null);
	// Keep the last card while the sheet slides away, so its content does not vanish mid-close.
	let shown = $state<SundayCard | null>(null);
	let sheet = $state(false);
	$effect(() => {
		if (card) shown = card;
	});
	$effect(() => {
		if (!sheet) openId = null;
	});
	// The row the sheet grew out of: it opens out of the row and shrinks back into it
	// (Sheet `from`, DESIGN.md "Card opens into its page").
	let fromRow = $state<HTMLElement | null>(null);
	function open(c: SundayCard, e?: Event) {
		fromRow = (e?.currentTarget as HTMLElement | undefined)?.closest('li') ?? null;
		openId = c.id;
		shown = c;
		sheet = true;
	}

	// "I can make it after all" (decision 2.1-1): only while the job is still open. It writes the
	// rota and cannot be undone from here, so it asks first (ConfirmSheet), then says what happened.
	let backFor = $state<HandedBack | null>(null);
	let backOpen = $state(false);
	let backBusy = $state(false);
	$effect(() => {
		if (!backOpen && !backBusy) backFor = null;
	});
	async function comeBack() {
		const h = backFor;
		if (!h) return;
		backBusy = true;
		try {
			await postAction('/my?/backAfterAll', { id: h.id });
			toast.show({
				message: `You're back on ${jobName(h.role)} on ${dayDate(h.date)}. The leaders can see it. Nobody is emailed.`,
				tone: 'ok'
			});
		} catch (e) {
			toast.show({ message: (e as Error).message, tone: 'error' });
		}
		backBusy = false;
		backOpen = false;
	}

	function title(c: SundayCard): string {
		const first = c.jobs[0];
		// "I can't make it" also marks the day away: say what it was (flow audit 2026-12-11).
		if (c.away) return handed.some((h) => h.date === c.date) ? 'Handed back' : 'Away, you told us';
		if (first) {
			if (c.special && c.note) return c.note;
			return `${serviceName(first.service)}${first.time ? ` ${nbTime(first.time)}` : ''}`;
		}
		if (c.shadow) return `Your first Sunday: watching ${c.shadow.job}`;
		if (c.learning) return 'Learning';
		return c.standby ? 'On standby' : 'On the rota';
	}
</script>

{#each groups as g (g.key)}
	<section class="grp" aria-labelledby="sl-{uid}-{g.key}">
		<h3 class="gh" id="sl-{uid}-{g.key}">
			{g.title}<span class="n">{g.rows.length + g.seats.length}</span>
		</h3>
		<ul class="sl">
			{#each g.rows as c (c.id)}
				<li in:appear class="li">
					<button type="button" class="row" aria-haspopup="dialog" onclick={(e) => open(c, e)}>
						<DateTile date={c.date} tone={c.away ? 'none' : (c.jobs[0]?.tone ?? 'none')} />
						<span class="text">
							<strong>{title(c)}</strong>
							<span class="meta" class:quiet={!(c.shadow || c.learning)}>
								<span class="visually-hidden">{longDate(c.date)}.</span>
								{c.when}{#if c.shadow?.buddy}, with {c.shadow
										.buddy}{/if}{#if c.learning && c.jobs.length}, someone learning beside you{/if}
							</span>
						</span>
						<span class="jobs">
							{#if !c.away}
								{#each c.jobs as j (j.slot)}<JobCell job={j.tone} name={j.role} />{/each}
							{/if}
						</span>
					</button>
					<span class="act">
						{#if holds(c) && !yes(c)}
							<form
								method="POST"
								action="/my?/confirm"
								use:busyEnhance={answers.enhance(c.id, c.date, true)}
							>
								<input type="hidden" name="id" value={c.id} />
								<Button type="submit" size="sm" variant="quiet" icon="check">
									Confirm<span class="visually-hidden"> {longDate(c.date)}</span>
								</Button>
							</form>
						{:else if holds(c)}
							<StatusMark>Confirmed</StatusMark>
						{/if}
						<button
							type="button"
							class="chev"
							aria-label="Details for {longDate(c.date)}"
							aria-haspopup="dialog"
							onclick={(e) => open(c, e)}
						>
							<Icon name="chevron" size={20} />
						</button>
					</span>
				</li>
			{/each}
			{#each g.seats as d (d.key)}
				<!-- A band Sunday, in the Worship colour beside its name (package 5). -->
				<li in:appear class="li">
					<a class="row" href="/worship-team/band">
						<DateTile date={d.date} tone="worship" />
						<span class="text">
							<strong>Band, {d.services}</strong>
							<span class="meta quiet">
								<span class="visually-hidden">{longDate(d.date)}.</span>
								{d.seats}
							</span>
						</span>
						<span class="jobs"><Badge tone="worship">Worship</Badge></span>
					</a>
					<!-- The same answer column as an AV row (Confirm or Confirmed, then the chevron), so the
					     jobs column lines up down the list; the answer itself is given on the band page. -->
					<span class="act">
						{#if d.toAnswer}
							<Button href="/worship-team/band" size="sm" variant="quiet" icon="check">
								Confirm<span class="visually-hidden"> the band on {longDate(d.date)}</span>
							</Button>
						{:else}
							<StatusMark>Confirmed</StatusMark>
						{/if}
						<a class="chev" href="/worship-team/band" aria-label="The band on {longDate(d.date)}">
							<Icon name="chevron" size={20} />
						</a>
					</span>
				</li>
			{/each}
		</ul>
	</section>
{/each}

{#if handed.length}
	<!-- What "I can't make it" leaves behind: the Sunday stays, with who is covering. -->
	<section class="grp" aria-labelledby="sl-{uid}-handed">
		<h3 class="gh" id="sl-{uid}-handed">
			Handed back<span class="n">{handed.length}</span>
		</h3>
		<p class="gl">You told us you can't make it. Thank you.</p>
		<ul class="ui-list">
			{#each handed as h (h.id + h.slot)}
				<ListRow title={jobName(h.role)} facts={[h.when]} size="dense">
					{#snippet leading()}
						<DateTile date={h.date} tone="none" />
					{/snippet}
					{#snippet status()}
						<span class="visually-hidden">{longDate(h.date)}.</span>
						{#if h.coveredBy}
							<StatusChip state="state-done" tone="neutral" label="Covered by {h.coveredBy}" />
						{:else}
							<StatusChip state="state-waiting" label="Finding cover" />
						{/if}
					{/snippet}
					{#snippet trailing()}
						{#if !h.coveredBy}
							<Button
								size="sm"
								variant="quiet"
								aria-haspopup="dialog"
								onclick={() => {
									backFor = h;
									backOpen = true;
								}}
							>
								I can make it<span class="visually-hidden">
									after all: {jobName(h.role)} on {longDate(h.date)}
								</span>
							</Button>
						{/if}
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	</section>
{/if}

<ConfirmSheet
	bind:open={backOpen}
	title={backFor
		? `Take ${jobName(backFor.role)} back on ${dayDate(backFor.date)}?`
		: 'Take it back?'}
	body="You go back on the rota for it. The leaders see it in the hub. Nobody is emailed."
	confirmLabel="Yes, I can make it"
	cancelLabel="Not now"
	busy={backBusy}
	busyLabel="Saving"
	onconfirm={comeBack}
/>

<Sheet bind:open={sheet} from={fromRow} title={shown ? longDate(shown.date) : 'This Sunday'}>
	{#if shown}
		{@const c = shown}
		{@const id = encodeURIComponent(c.id)}
		<div class="more">
			<p class="meta">{title(c)}, {c.when.toLowerCase()}</p>
			{#each c.jobs as j (j.slot)}
				<p class="job">
					<JobCell job={j.tone} name={j.role} />
					<span class="meta">
						{serviceName(j.service)}{j.time ? ` ${nbTime(j.time)}` : ''}, {j.room}{j.arrive
							? `. Arrive by ${nbTime(j.arrive)}`
							: ''}
					</span>
				</p>
			{/each}
			{#if c.note && !(c.special && c.jobs.length)}<p class="meta">{c.note}</p>{/if}
			{#if holds(c)}
				<p class="state">
					{#if yes(c)}<StatusMark>You've said you'll be there</StatusMark>
					{:else if c.lapsed}<StatusChip
							state="state-not-yet"
							label="Your jobs changed. Say it again?"
						/>
					{:else}<StatusMark tone="neutral">Not yet answered</StatusMark>{/if}
				</p>
			{/if}
			<div class="acts">
				{#if holds(c)}
					<form
						method="POST"
						action={yes(c) ? '/my?/unconfirm' : '/my?/confirm'}
						use:busyEnhance={answers.enhance(c.id, c.date, !yes(c))}
					>
						<input type="hidden" name="id" value={c.id} />
						<Button type="submit" variant={yes(c) ? 'secondary' : 'primary'} icon="check" full>
							{yes(c) ? 'Change answer' : "I'll be there"}
						</Button>
					</form>
					<Button
						variant="secondary"
						full
						href="/my/cant-make-it?id={id}"
						onclick={(e: MouseEvent) => {
							if (e.metaKey || e.ctrlKey || e.shiftKey) return;
							e.preventDefault();
							sheet = false;
							oncant(c);
						}}
					>
						I can't make it
					</Button>
					<Button variant="quiet" href="/my/checklist?id={id}" icon="list">Checklist</Button>
				{/if}
				{#if !c.shadow}
					<Button variant="quiet" href="/my/calendar.ics?id={id}" download icon="calendar">
						Add to my calendar
					</Button>
				{:else}
					<Button variant="quiet" href="/my/first-sunday" icon="list">
						Read the First Sunday pack
					</Button>
				{/if}
			</div>
		</div>
	{/if}
</Sheet>

<style>
	.grp + .grp {
		border-top: 1px solid var(--ln);
	}
	.gh {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		margin: 0;
		padding: var(--s-3) var(--card-pad) var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	/* One line for the whole "Handed back" group, not a line per row. */
	.gl {
		margin: 0;
		padding: 0 var(--card-pad) var(--s-1);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.n {
		color: var(--ink3);
		font-weight: var(--w-semi);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	.sl {
		list-style: none;
		margin: 0;
		padding: 0;
		container-type: inline-size;
	}
	.sl > li + li {
		border-top: 1px solid var(--ln);
	}
	/* The row is the open button and, beside it, the answer and a chevron. */
	.li {
		display: flex;
		align-items: center;
		min-height: 64px;
	}
	/* Three columns, the same in every row: date, words, job. */
	.row {
		flex: 1 1 auto;
		min-width: 0;
		align-self: stretch;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) var(--job-w);
		grid-template-areas: 'tile text jobs';
		align-items: center;
		column-gap: var(--s-3);
		row-gap: var(--s-1);
		padding: var(--s-2) var(--s-2) var(--s-2) var(--card-pad);
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:focus-visible,
	.chev:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	/* The tile is a little smaller in a row than on its own. */
	.row :global(.tile) {
		grid-area: tile;
		width: 48px;
		height: 48px;
	}
	.text {
		grid-area: text;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		min-width: 0;
	}
	.text strong {
		font-weight: var(--w-semi);
	}
	.jobs {
		grid-area: jobs;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.jobs :global(.jc) {
		min-height: 22px;
		gap: var(--s-2);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-h) var(--s-3);
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.act {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-1);
		padding-right: var(--s-1);
	}
	.act form {
		display: contents;
	}
	.chev {
		display: grid;
		place-items: center;
		width: var(--tap);
		min-height: var(--tap);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink3);
		cursor: pointer;
	}
	.chev :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
	}
	.chev:hover :global(svg) {
		transform: translateX(2px);
	}
	/* A narrow list: the job moves under the words, still on one line down the list. */
	@container (max-width: 34rem) {
		.row {
			grid-template-columns: auto minmax(0, 1fr);
			grid-template-areas:
				'tile text'
				'tile jobs';
		}
		/* 56px rows: the title over the job, "In 35 days" kept for screen readers (the date tile
		   says the date); rows with a note about a first Sunday keep their words. */
		.li {
			min-height: 56px;
			/* Too narrow for the words and the answer: the answer drops under, never a split job name. */
			flex-wrap: wrap;
		}
		.row {
			flex: 1 1 15rem;
		}
		.jobs :global(.jc) {
			inline-size: auto;
		}
		.jobs :global(.nm) {
			overflow-wrap: normal;
		}
		.row {
			padding-block: var(--s-1h);
			row-gap: 0;
		}
		.row :global(.tile) {
			width: 44px;
			height: 46px;
		}
		.meta.quiet {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		/* The whole row opens the details, so the chevron is left out and the answer keeps the room. */
		.act {
			padding-right: var(--card-pad);
		}
		.chev {
			display: none;
		}
	}
	.more {
		display: grid;
		gap: var(--s-3);
	}
	.job {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin: 0;
	}
	.state {
		margin: 0;
	}
	.acts {
		display: grid;
		gap: var(--s-2);
		margin-top: var(--s-1);
	}
	.acts form {
		display: contents;
	}
	@media (prefers-reduced-motion: reduce) {
		.chev :global(svg) {
			transition: none;
		}
		.chev:hover :global(svg) {
			transform: none;
		}
	}
</style>
