<script lang="ts">
	// What we need for each Sunday: ONE dated table of the next six Sundays, never a card each.
	// A Sunday is a head row (the day, its series and who preaches, what is still waiting, and
	// its two adds) over a row per thing with a status the leader taps: Waiting, In or Not needed.
	// A Sunday with nothing asked for is that one quiet head row. From 1280px the rows are true
	// columns (what, from, service, due); below that a row is the thing over one line of facts;
	// on a phone the Sundays are a list of weeks with the nearest open. Nothing is emailed or
	// pushed to the preacher; this is the leaders' own list. "Waiting" is neutral, never red.
	// With nothing on the list at all the page is ONE empty state that fills the panel.
	// "Add what we need" in the header opens the sheet for any coming Sunday. "Add the usual
	// four" is offered while a Sunday has fewer than four things, so a full week keeps one add.
	// On a phone a thing's status and Edit share one line, and Remove waits in the sheet.
	import { serviceName } from '#lib/catalog.js';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { postAction } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { Button, Card, EmptyState, Field, Sheet, StatusChip } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		NEED_STATUSES,
		dayWords,
		defaultDue,
		dueWords,
		needsAttention,
		type Need
	} from '#lib/prep.js';
	import type { PrepNeedsData } from '#lib/prep.js';

	let { data, form }: { data: PrepNeedsData; form?: { message?: string; added?: number } | null } =
		$props();

	const now = $derived(new Date(data.now));
	const waitingSoon = $derived(
		data.sundays.flatMap((s) => s.needs).filter((n) => needsAttention(n, now)).length
	);
	const total = $derived(data.sundays.reduce((a, s) => a + s.needs.length, 0));
	const status = $derived(
		total
			? `${total} things on the list, ${waitingSoon} waiting and due within a day. Nothing here emails anyone.`
			: 'Nothing on the list yet. Nothing here emails anyone.'
	);

	let open = $state(false);
	let busy = $state(false);
	let id = $state('');
	let sunday = $state('');
	let service = $state('');
	let what = $state('');
	let from = $state('');
	let dueDate = $state('');
	let dueTime = $state('17:00');
	const serviceChoices = $derived(data.sundays.find((x) => x.date === sunday)?.services ?? []);
	const sundayOptions = $derived(
		data.sundays.map((x) => ({ value: x.date, label: dayWords(x.date) }))
	);
	const next = $derived(data.sundays[0]);
	/** The usual list is four things: a Sunday that already has that many keeps one add. */
	const USUAL = 4;
	type Sunday = PrepNeedsData['sundays'][number];
	/** "2 waiting, 1 in" for a Sunday's head row; '' when nothing is asked for. */
	function summary(s: Sunday): string {
		const w = s.needs.filter((n) => n.status === 'waiting').length;
		const i = s.needs.filter((n) => n.status === 'in').length;
		const parts = [w ? `${w} waiting` : '', i ? `${i} in` : ''].filter(Boolean);
		return parts.length ? parts.join(', ') : s.needs.length ? 'Nothing waiting' : '';
	}
	const about = (s: Sunday) =>
		[s.series || 'No series set', s.preaching ? `Preaching: ${s.preaching}` : '']
			.filter(Boolean)
			.join(' · ');
	// Phone: the weeks fold, the nearest open. From 640px every week is open (CSS), so this
	// state only matters on a phone.
	let shut = $state<Record<string, boolean>>({});
	const isShut = (date: string, i: number) => shut[date] ?? i > 0;

	function openNew(date: string) {
		id = '';
		service = '';
		what = from = '';
		pickSunday(date);
		open = true;
	}
	/** A new need follows its Sunday: the usual due time, and no service that Sunday lacks. */
	function pickSunday(date: string) {
		sunday = date;
		[dueDate, dueTime] = defaultDue(date).split('T');
		if (!data.sundays.find((x) => x.date === date)?.services.includes(service)) service = '';
	}
	function openEdit(n: Need) {
		id = n.id;
		sunday = n.sunday;
		service = n.service;
		what = n.what;
		from = n.from;
		[dueDate, dueTime] = n.dueAt.split('T');
		open = true;
	}
	const dueAt = $derived(dueDate && dueTime ? `${dueDate}T${dueTime}` : '');
	/** Remove, then offer it back: the row goes on one tap. */
	const removing =
		(needId: string, words: string): SubmitFunction =>
		() =>
		async ({ result, update }) => {
			open = false;
			await update({ reset: false });
			if (result.type === 'success')
				toast.show({
					message: `Removed ${words}.`,
					undo: () => postAction('?/restore&id=' + needId, {})
				});
		};
</script>

<ContentHeader {status}>
	{#snippet primary()}
		{#if next}
			<Button icon="plus" onclick={() => openNew(next.date)}>Add what we need</Button>
		{/if}
	{/snippet}
</ContentHeader>

{#if form?.message && !open}<Notice bad>{form.message}</Notice>{/if}
{#if form && 'added' in form}
	<Notice>
		{form.added ? `Added ${form.added} to the list.` : 'The usual list was already there.'}
	</Notice>
{/if}

{#if !total}
	<div class="empty">
		<EmptyState title="Nothing asked for yet" icon="list">
			List what each Sunday needs and when it is due: slides, scripture, a video, announcements.
			Start with the usual four, then change them.
			{#snippet action()}
				{#if next}
					<form method="POST" action="?/usual" use:enhance>
						<input type="hidden" name="sunday" value={next.date} />
						<Button type="submit" variant="secondary">
							Add the usual four for {dayWords(next.date)}
						</Button>
					</form>
				{/if}
			{/snippet}
		</EmptyState>
	</div>
{:else}
	<Card as="div" pad="flush">
		<div class="tbl">
			<div class="cols" aria-hidden="true">
				<span>What we need</span><span>From</span><span>Service</span><span>Due</span>
				<span>Status</span><span></span>
			</div>
			{#each data.sundays as s, i (s.date)}
				{@const sum = summary(s)}
				{@const closed = isShut(s.date, i)}
				<section
					class="week"
					class:closed
					class:none={!s.needs.length}
					aria-label={dayWords(s.date)}
				>
					<div class="whead">
						<!-- Phone: the head is the fold's button. From 640px it is plain words. -->
						<button
							type="button"
							class="wbtn phone"
							aria-expanded={!closed}
							onclick={() => (shut[s.date] = !closed)}
						>
							<span class="day">{dayWords(s.date)}</span>
							<span class="about">{about(s)}</span>
							<span class="sum">{sum || 'Nothing asked for yet'}</span>
							<span class="chev"><Icon name="chevron" size={18} /></span>
						</button>
						<div class="wwords wide">
							<h3 class="day">{dayWords(s.date)}</h3>
							<span class="about">{about(s)}</span>
							<span class="sum">{sum || 'Nothing asked for yet'}</span>
						</div>
						<div class="wacts wide">
							{#if s.needs.length < USUAL}
								<form method="POST" action="?/usual" use:enhance>
									<input type="hidden" name="sunday" value={s.date} />
									<Button
										type="submit"
										variant="quiet"
										size="sm"
										aria-label="Add the usual four for {dayWords(s.date)}"
									>
										Add the usual four
									</Button>
								</form>
							{/if}
							<Button
								type="button"
								variant="secondary"
								size="sm"
								icon="plus"
								aria-label="Add one for {dayWords(s.date)}"
								onclick={() => openNew(s.date)}
							>
								Add one
							</Button>
						</div>
					</div>
					<div class="wbody">
						<div class="winner">
							{#if s.needs.length}
								<ul class="needs">
									{#each s.needs as n (n.id)}
										{@const soon = needsAttention(n, now)}
										<li class="need" class:muted={n.status === 'not-needed'}>
											<div class="what">
												<strong>{n.what}</strong>
												<span class="meta">
													{n.from ? `From ${n.from}` : 'From anyone'}{n.service
														? `, ${serviceName(n.service)}`
														: ''}, due {dueWords(n.dueAt)}
													{#if soon}<StatusChip
															label="Within a day"
															tone="neutral"
															icon="clock"
														/>{/if}
												</span>
											</div>
											<span class="cell">{n.from || 'Anyone'}</span>
											<span class="cell">{serviceName(n.service) || 'Every service'}</span>
											<span class="cell due">
												{dueWords(n.dueAt)}
												{#if soon}<StatusChip
														label="Within a day"
														tone="neutral"
														icon="clock"
													/>{/if}
											</span>
											<div class="seg" role="group" aria-label="Status of {n.what}">
												{#each NEED_STATUSES as st (st.key)}
													<form method="POST" action="?/status&id={n.id}&to={st.key}" use:enhance>
														<button
															type="submit"
															class="pick"
															aria-pressed={n.status === st.key}
															aria-label="{st.label}: {n.what}"
														>
															{st.label}
														</button>
													</form>
												{/each}
											</div>
											<div class="acts">
												<Button
													type="button"
													variant="secondary"
													size="sm"
													aria-label="Edit {n.what}"
													onclick={() => openEdit(n)}
												>
													Edit
												</Button>
												<form
													method="POST"
													action="?/archive&id={n.id}"
													use:enhance={removing(n.id, n.what)}
												>
													<Button
														type="submit"
														variant="quiet"
														size="sm"
														aria-label="Remove {n.what}"
													>
														Remove
													</Button>
												</form>
											</div>
										</li>
									{/each}
								</ul>
							{/if}
							<div class="wacts phone">
								{#if s.needs.length < USUAL}
									<form method="POST" action="?/usual" use:enhance>
										<input type="hidden" name="sunday" value={s.date} />
										<Button type="submit" variant="secondary" size="sm">Add the usual four</Button>
									</form>
								{/if}
								<Button type="button" size="sm" icon="plus" onclick={() => openNew(s.date)}>
									Add one
								</Button>
							</div>
						</div>
					</div>
				</section>
			{/each}
		</div>
	</Card>
{/if}

<Sheet bind:open title={id ? 'Edit what we need' : 'Add what we need'} side="right" size="tall">
	<form
		id="need-form"
		method="POST"
		action={id ? `?/save&id=${id}` : '?/save'}
		class="stack"
		use:enhance={() => {
			busy = true;
			return async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success') open = false;
				busy = false;
			};
		}}
	>
		{#if form?.message && open}<Notice bad>{form.message}</Notice>{/if}
		{#if id || sundayOptions.length < 2}
			<input type="hidden" name="sunday" value={sunday} />
		{:else}
			<Field
				label="Which Sunday"
				id="need-sunday"
				name="sunday"
				type="select"
				options={sundayOptions}
				bind:value={sunday}
				onchange={(e) => pickSunday(e.currentTarget.value)}
			/>
		{/if}
		<input type="hidden" name="dueAt" value={dueAt} />
		<Field
			label="What do you need?"
			id="need-what"
			name="what"
			bind:value={what}
			hint="Like: Sermon slides"
		/>
		<Field
			label="Who is it from?"
			id="need-from"
			name="from"
			bind:value={from}
			hint="A role or a first name, like Preacher or Sam. No emails or numbers."
		/>
		{#if serviceChoices.length > 1}
			<Field
				label="Which service"
				id="need-service"
				name="service"
				type="select"
				options={[
					{ value: '', label: 'Every service' },
					...serviceChoices.map((c) => ({ value: c, label: serviceName(c) }))
				]}
				bind:value={service}
			/>
		{:else}
			<input type="hidden" name="service" value={service} />
		{/if}
		<div class="pair">
			<Field label="Due day" id="need-due-date" type="date" bind:value={dueDate} />
			<Field label="Due time" id="need-due-time" type="time" bind:value={dueTime} />
		</div>
		<p class="adm-meta under">The Thursday before at 5:00 PM, unless you change it.</p>
	</form>
	{#if id}
		<form
			method="POST"
			action="?/archive&id={id}"
			class="put-away"
			use:enhance={removing(id, what)}
		>
			<Button type="submit" variant="quiet">Remove this from the list</Button>
		</form>
	{/if}
	{#snippet footer()}
		<Button type="submit" form="need-form" disabled={busy}>{busy ? 'Saving...' : 'Save'}</Button>
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<style>
	.empty {
		display: grid;
		place-items: center;
		min-height: 50dvh;
	}
	/* One grid for the whole table, so every Sunday's rows share the same columns (subgrid).
	   Up to 1280px a row is three parts: the thing over its facts, the status, the actions. */
	.tbl {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto;
		column-gap: var(--s-4);
	}
	.cols,
	.week,
	.whead,
	.wbody,
	.winner,
	.needs,
	.need {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: subgrid;
	}
	.cols {
		display: none;
		padding: var(--s-2) var(--card-pad);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.week {
		border-top: 1px solid var(--ln);
	}
	.week:first-of-type {
		border-top: 0;
	}
	.whead {
		align-items: center;
		min-height: var(--row-h, 48px);
		padding: var(--s-2) var(--card-pad);
		background: var(--sf2);
	}
	.wwords {
		grid-column: 1 / 2;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-3);
		min-width: 0;
	}
	.day {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		white-space: nowrap;
	}
	.about,
	.sum {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.sum {
		font-weight: var(--w-semi);
	}
	/* A Sunday with nothing asked for is one quiet row. */
	.week.none .whead {
		background: transparent;
	}
	.week.none .day {
		font-weight: var(--w-semi);
	}
	.week.none .sum {
		color: var(--ink3);
		font-weight: var(--w-regular);
	}
	.wacts {
		grid-column: 2 / -1;
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--s-2);
	}
	.needs {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.need {
		align-items: center;
		min-height: var(--row-h, 48px);
		padding: var(--s-2) var(--card-pad);
		border-top: 1px solid var(--ln);
	}
	.need.muted .what,
	.need.muted .cell {
		opacity: 0.7;
	}
	.what {
		display: grid;
		min-width: 0;
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.cell {
		display: none;
	}
	.seg {
		display: inline-flex;
		border: 1px solid var(--edge);
		border-radius: var(--r-sm);
		overflow: hidden;
	}
	.pick {
		min-height: var(--btn-h);
		padding-inline: var(--s-3);
		font: inherit;
		font-size: var(--t-sm);
		background: var(--sf);
		color: var(--ink2);
		border: 0;
		border-left: 1px solid var(--edge);
		cursor: pointer;
		white-space: nowrap;
	}
	.pick:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.seg form:first-child .pick {
		border-left: 0;
	}
	.pick[aria-pressed='true'] {
		background: var(--skybg);
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.acts {
		display: inline-flex;
		justify-content: flex-end;
		gap: var(--s-1);
	}
	.phone {
		display: none;
	}
	.under {
		margin: calc(var(--s-2) * -1) 0 0;
	}
	.put-away {
		margin-top: var(--s-4);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}

	/* True columns once there is room for them: the facts leave the line under the thing. */
	@media (min-width: 1280px) {
		.tbl {
			grid-template-columns:
				minmax(12rem, 2fr) minmax(6rem, 1fr) minmax(6rem, 1fr) minmax(8rem, 1.2fr)
				auto auto;
		}
		.cols {
			display: grid;
		}
		.meta {
			display: none;
		}
		.cell {
			display: block;
			min-width: 0;
			font-size: var(--t-sm);
		}
		.cell.due {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--s-1) var(--s-2);
		}
		.wwords {
			grid-column: 1 / 5;
		}
		.wacts {
			grid-column: 5 / -1;
		}
	}

	/* A phone: a list of weeks, the nearest open; a row stacks. */
	@media (max-width: 639.98px) {
		.tbl,
		.cols,
		.week,
		.whead,
		.winner,
		.needs,
		.need {
			grid-template-columns: minmax(0, 1fr);
		}
		.wide {
			display: none;
		}
		.phone {
			display: flex;
		}
		.whead {
			padding: 0;
		}
		.wbtn {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			gap: 0 var(--s-3);
			align-items: center;
			width: 100%;
			min-height: 56px;
			padding: var(--s-2) var(--card-pad);
			border: 0;
			background: transparent;
			color: inherit;
			font: inherit;
			text-align: start;
			cursor: pointer;
		}
		.wbtn:focus-visible {
			outline: 3px solid var(--acc);
			outline-offset: -3px;
		}
		.wbtn .about,
		.wbtn .sum {
			grid-column: 1;
		}
		.chev {
			grid-column: 2;
			grid-row: 1 / span 3;
			display: grid;
			color: var(--ink3);
			transition: rotate var(--dur-2) var(--ease-out);
			rotate: 90deg;
		}
		.week.closed .chev {
			rotate: 0deg;
		}
		/* The fold: the body's one row goes from 1fr to 0fr, so it glides shut (nothing snaps). */
		.wbody {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: 1fr;
			transition: grid-template-rows var(--dur-2) var(--ease-out);
		}
		.week.closed .wbody {
			grid-template-rows: 0fr;
		}
		.winner {
			min-height: 0;
			overflow: hidden;
			visibility: visible;
			transition: visibility 0s;
		}
		.week.closed .winner {
			visibility: hidden;
			transition: visibility 0s var(--dur-2);
		}
		/* A thing over one line: its status, then its two buttons at the end. */
		.need {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--s-2);
		}
		.what {
			flex: 1 1 100%;
		}
		.acts {
			margin-inline-start: auto;
		}
		/* Remove waits in the sheet on a phone, so the status and Edit fit one line. */
		.acts form {
			display: none;
		}
		.wacts.phone {
			grid-column: 1;
			justify-content: flex-start;
			padding: var(--s-3) var(--card-pad);
			border-top: 1px solid var(--ln);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.wbody,
		.chev,
		.week.closed .winner {
			transition: none;
		}
	}
	/* Two short fields side by side, their boxes on one line (neither carries a hint). */
	.pair {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--s-3);
		align-items: start;
	}
</style>
