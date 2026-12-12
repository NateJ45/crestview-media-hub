<script lang="ts">
	// Offer a swap: pick one of your Sundays, see who could take the job and what they are down
	// for, pick one of their Sundays, read the sentence that names both sides, then send the ask
	// (or post the job to everyone trained). A pick alone sends nothing. Swaps offered to you
	// come first on a phone when there are any; your own are last, each with its date. Nothing
	// changes on the rota until a leader approves.
	import { busyEnhance, menuAction } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import { appear, leave, listFlip } from '#lib/motion.js';
	import { dayDate, longDate, shortDate } from '#lib/team.js';
	import {
		ActionBar,
		Button,
		Card,
		EmptyState,
		Hidden,
		PageHeader,
		StatusChip,
		StatusKey
	} from '#lib/components/ui/index.js';
	import { TRAINING_KEY } from '#lib/status-keys.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import ChoiceGroup from '#lib/components/ChoiceGroup.svelte';
	import SwapDayPick from '#lib/components/team/SwapDayPick.svelte';
	import StepHeading from '#lib/components/team/StepHeading.svelte';
	import SwapPartner from '#lib/components/team/SwapPartner.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import RowList from '#lib/components/team/RowList.svelte';
	import type { SwapStatus } from '#lib/swaps.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let busy = $state('');
	const watch = (key: string) => ({
		toast: true,
		busy: (b: boolean) => (busy = b ? key : '')
	});

	// Answering a swap and taking yours back show at once (DESIGN.md "Saves that show at once";
	// D1 only, nobody is emailed): the answered row leaves and yours says "Taken back" before the
	// hub replies, and both come back with an error toast if it refuses. The offers card keeps its
	// place on the page until the reload, so nothing jumps.
	const answered = new Overlay<boolean>();
	const offers = $derived(data.offers.filter((o) => !answered.shown(o.id, false)));
	const takenBack = new Overlay<boolean>();
	const mine = $derived(
		data.mine.map((m) =>
			takenBack.shown(m.id, false)
				? { ...m, status: 'withdrawn' as SwapStatus, canWithdraw: false, waitingOn: '' }
				: m
		)
	);

	type Tone = 'info' | 'ok' | 'warn' | 'neutral';
	const STATUS: Record<SwapStatus, [string, Tone]> = {
		open: ['Waiting for a yes', 'info'],
		agreed: ['Waiting for a leader', 'info'],
		approving: ['Being approved', 'info'],
		done: ['Swapped', 'ok'],
		declined: ['Not this time', 'neutral'],
		withdrawn: ['Taken back', 'neutral'],
		refused: ['Rota kept as it was', 'neutral'],
		expired: ['Lapsed', 'neutral'],
		stale: ['Rota had changed', 'warn'],
		half: ['Ask a leader', 'warn']
	};
	const day = $derived(data.days.find((d) => d.id === data.id));

	// The one seat picked, across every job card: its form sends only from the docked bar.
	type Pick = { key: string; form: string; summary: string };
	let pick = $state<Pick | null>(null);
	// The header says where things stand: asks waiting on you first, then your own.
	const waitingMine = $derived(
		mine.filter((m) => ['open', 'agreed', 'approving'].includes(m.status)).length
	);
	const status = $derived(
		offers.length
			? `${offers.length} waiting on you`
			: waitingMine
				? `${waitingMine} of yours waiting`
				: undefined
	);
	// Another Sunday (or a reload after sending) starts with nothing picked.
	$effect(() => {
		void data.id;
		void data.jobs;
		pick = null;
	});
</script>

<svelte:head><title>Swap a Sunday · Crestview Media &amp; Worship</title></svelte:head>

{#snippet offered()}
	<Card
		title="Offered to you"
		sem="cover"
		figure={offers.length || undefined}
		pad={offers.length ? 'flush' : 'line'}
	>
		{#if offers.length === 0}
			<p class="fine">Nobody has asked you to swap.</p>
		{:else}
			<RowList>
				{#each offers as o (o.id)}
					<li
						animate:listFlip
						in:appear
						out:leave
						use:contextMenu={() => ({
							label: `${o.from}: ${o.job}`,
							groups: [
								[
									{
										label: 'Not for me',
										icon: 'close',
										onselect: () =>
											void answered.run(o.id, true, () =>
												menuAction('?/answer', { swap: o.id, answer: 'no' })
											)
									}
								]
							]
						})}
					>
						<strong>
							{o.from}: {o.job}, {shortDate(o.date)}
						</strong>
						<form
							method="POST"
							action="?/answer"
							class="cluster"
							use:busyEnhance={answered.enhance(o.id, true, watch(o.id))}
						>
							<Hidden fields={{ swap: o.id }} />
							<span class="fine">You give</span>
							{#each o.seats as s (s.serviceId + s.slot)}
								<Button
									type="submit"
									size="sm"
									variant="secondary"
									name="want"
									value="{s.serviceId}|{s.slot}"
									disabled={busy === o.id}
									aria-label="Yes: you give {s.job} on {longDate(s.date)}"
								>
									Yes: {shortDate(s.date)}, {s.job}
								</Button>
							{/each}
							<Button
								type="submit"
								size="sm"
								variant="quiet"
								name="answer"
								value="no"
								disabled={busy === o.id}
							>
								Not for me
							</Button>
						</form>
					</li>
				{/each}
			</RowList>
		{/if}
	</Card>
{/snippet}

<div class="page-wrap">
	<PageHeader
		title="Swap a Sunday"
		lede="Trade a job with someone. The rota changes only when a leader approves."
		{status}
		back={{ href: '/my', label: 'My Sundays' }}
	/>

	<div class="swap-cols">
		<!-- On a phone, an ask waiting on you comes before anything you might start. -->
		{#if data.offers.length}<div class="a-offers">{@render offered()}</div>{/if}

		<div class="a-main stack">
			{#if data.days.length}
				<section class="stack" aria-labelledby="swap-give">
					<StepHeading n={1} id="swap-give">The Sunday you want to give</StepHeading>
					<SwapDayPick days={data.days} picked={data.id} tour="swap-sundays" />
				</section>
			{/if}
			{#if !day}
				<Card pad="lg" label="Nothing to swap">
					<EmptyState title="You have no upcoming jobs to swap" icon="calendar">
						When you are next on the rota, you can offer that job here.
					</EmptyState>
				</Card>
			{:else}
				<StepHeading n={2}>Who could take it, and what you take in return</StepHeading>
				{#each data.jobs as j (data.id + j.slot)}
					{@const nobody = !j.partners.some((p) => p.seats.length)}
					<Card
						tour={j === data.jobs[0] ? 'swap-people' : undefined}
						title="{j.words}, {dayDate(day.date)}"
						sem="cover"
						pad="flush"
					>
						{#if j.offered}
							<RowList>
								<li class="fine cluster">
									<Icon name="check" size={18} /> This job is already offered. See "Your swaps".
								</li>
							</RowList>
						{:else if j.partners.length === 0}
							<RowList>
								<li class="fine">Nobody else is trained for this job and free that day.</li>
							</RowList>
						{:else}
							<StatusKey items={TRAINING_KEY} />
							<ul class="ui-list" aria-label="Who could take {j.words}">
								{#each j.partners as p, pi (p.name)}
									{@const formId = `swap-${j.slot}-${pi}`}
									{@const seats = p.seats.slice(0, 4)}
									<SwapPartner name={p.name} level={p.level}>
										{#if seats.length}
											<form
												id={formId}
												method="POST"
												action="?id={encodeURIComponent(data.id)}&/offer"
												use:busyEnhance={watch(formId)}
											>
												<Hidden fields={{ id: data.id, slot: j.slot, asked: p.name }} />
												<ChoiceGroup
													legend="You take one of {p.name}'s"
													cols={seats.length === 3 ? 3 : 2}
												>
													{#each seats as s (s.serviceId + s.slot)}
														{@const key = `${formId}|${s.serviceId}|${s.slot}`}
														<ChoiceChip
															type="radio"
															name="want"
															value="{s.serviceId}|{s.slot}"
															label={shortDate(s.date)}
															hint={s.job}
															shape="tile"
															checked={pick?.key === key}
															onchange={() =>
																(pick = {
																	key,
																	form: formId,
																	summary: `Ask ${p.name}: you take ${s.job} on ${shortDate(s.date)}, ${p.name} takes ${j.words} on ${shortDate(day.date)}.`
																})}
														/>
													{/each}
												</ChoiceGroup>
												<!-- Without scripts there is no docked bar: the row sends itself. -->
												<p class="nojs">
													<Button type="submit" size="sm" variant="secondary">Ask {p.name}</Button>
												</p>
											</form>
										{:else}
											<p class="fine">Nothing of theirs you could take in return.</p>
										{/if}
									</SwapPartner>
								{/each}
							</ul>
							{#if !nobody}
								<RowList>
									<li>
										<form
											class="cluster"
											method="POST"
											action="?id={encodeURIComponent(data.id)}&/offer"
											use:busyEnhance={watch(j.slot)}
										>
											<Hidden fields={{ id: data.id, slot: j.slot }} />
											<Button type="submit" variant="secondary" icon="team" busy={busy === j.slot}>
												Post to everyone trained
											</Button>
											<span class="fine">The first to say yes picks which Sunday you take.</span>
										</form>
									</li>
								</RowList>
							{/if}
						{/if}
					</Card>
				{/each}
				<!-- The confirm: docked by the thumb on a phone, a row under the cards from 1024px.
				     It names both sides before anything is sent. -->
				<ActionBar
					desktop="inline"
					note={pick?.summary}
					primary={pick
						? {
								label: 'Send the ask',
								type: 'submit',
								form: pick.form,
								busy: busy === pick.form,
								busyLabel: 'Sending'
							}
						: undefined}
					secondary={pick ? { label: 'Cancel', onclick: () => (pick = null) } : undefined}
				/>
			{/if}
		</div>

		{#if !data.offers.length}<div class="a-offers">{@render offered()}</div>{/if}

		<div class="a-mine" data-tour="swap-mine">
			<Card title="Your swaps" sem="cover" pad={mine.length ? 'flush' : 'line'}>
				{#if mine.length === 0}
					<p class="fine">Nothing offered yet.</p>
				{:else}
					<RowList>
						{#each mine as m (m.id)}
							<li
								animate:listFlip
								in:appear
								out:leave
								use:contextMenu={() =>
									m.canWithdraw
										? {
												label: m.words,
												groups: [
													[
														{
															label: 'Take it back',
															icon: 'close',
															onselect: () =>
																void takenBack.run(m.id, true, () =>
																	menuAction('?/withdraw', { swap: m.id })
																)
														}
													]
												]
											}
										: null}
							>
								<span class="what">
									<strong>{m.words}</strong>
									<span class="fine">{m.meta}</span>
								</span>
								{#if m.status === 'half'}<p class="fine">
										{m.sentence}. Only part of it reached the rota.
									</p>{/if}
								<span class="cluster">
									<StatusChip
										label={m.waitingOn ? `Waiting for ${m.waitingOn}` : STATUS[m.status][0]}
										tone={STATUS[m.status][1]}
									/>
									{#if m.canWithdraw}
										<form
											method="POST"
											action="?/withdraw"
											use:busyEnhance={takenBack.enhance(m.id, true, { toast: true })}
										>
											<Hidden fields={{ swap: m.id }} />
											<Button type="submit" size="sm" variant="quiet">Take it back</Button>
										</form>
									{/if}
								</span>
							</li>
						{/each}
					</RowList>
				{/if}
			</Card>
		</div>
	</div>
</div>

<style>
	.what {
		display: grid;
		gap: var(--s-h);
	}
</style>
