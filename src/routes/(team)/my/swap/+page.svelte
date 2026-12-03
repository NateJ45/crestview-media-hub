<script lang="ts">
	// Offer a swap: pick one of your Sundays, see who could take the job and what they are down
	// for, pick one of their Sundays, read the sentence that names both sides, then send the ask
	// (or post the job to everyone trained). A pick alone sends nothing. Swaps offered to you
	// come first on a phone when there are any; your own are last, each with its date. Nothing
	// changes on the rota until a leader approves.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { appear, leave, listFlip } from '#lib/motion.js';
	import { dayDate, longDate, shortDate } from '#lib/team.js';
	import {
		ActionBar,
		Button,
		Card,
		Chip,
		ChipRow,
		EmptyState,
		Hidden,
		PageHeader,
		StatusChip
	} from '#lib/components/ui/index.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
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
	// Another Sunday (or a reload after sending) starts with nothing picked.
	$effect(() => {
		void data.id;
		void data.jobs;
		pick = null;
	});
</script>

<svelte:head><title>Swap a Sunday · Crestview Media Team</title></svelte:head>

{#snippet offered()}
	<Card
		title="Offered to you"
		sem="cover"
		figure={data.offers.length || undefined}
		pad={data.offers.length ? 'flush' : 'line'}
	>
		{#if data.offers.length === 0}
			<p class="fine">Nobody has asked you to swap.</p>
		{:else}
			<RowList>
				{#each data.offers as o (o.id)}
					<li animate:listFlip in:appear out:leave>
						<strong>
							{o.from}: {o.job}, {shortDate(o.date)}
						</strong>
						<form method="POST" action="?/answer" class="cluster" use:busyEnhance={watch(o.id)}>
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
		back={{ href: '/my', label: 'My Sundays' }}
	/>

	<div class="swap-cols">
		<!-- On a phone, an ask waiting on you comes before anything you might start. -->
		{#if data.offers.length}<div class="a-offers">{@render offered()}</div>{/if}

		<div class="a-main stack">
			{#if data.days.length > 1}
				<ChipRow kind="views" label="Which of your Sundays" tour="swap-sundays">
					{#each data.days as d (d.id)}
						<Chip
							label={dayDate(d.date)}
							icon="calendar"
							selected={d.id === data.id}
							href="/my/swap?id={encodeURIComponent(d.id)}"
							replace
						/>
					{/each}
				</ChipRow>
			{/if}
			{#if !day}
				<Card pad="lg" label="Nothing to swap">
					<EmptyState title="You have no upcoming jobs to swap" icon="calendar">
						When you are next on the rota, you can offer that job here.
					</EmptyState>
				</Card>
			{:else}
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
							<RowList label="Who could take {j.words}">
								{#each j.partners as p, pi (p.name)}
									{@const formId = `swap-${j.slot}-${pi}`}
									<li>
										<span class="cluster">
											<strong>{p.name}</strong>
											<StatusChip
												label={p.level === 'Trained' ? 'Trained' : 'Learning'}
												tone={p.level === 'Trained' ? 'ok' : 'info'}
											/>
										</span>
										{#if p.seats.length}
											<form
												id={formId}
												method="POST"
												action="?id={encodeURIComponent(data.id)}&/offer"
												use:busyEnhance={watch(formId)}
											>
												<Hidden fields={{ id: data.id, slot: j.slot, asked: p.name }} />
												<fieldset class="plain-set">
													<legend class="fine">Trade for one of {p.name}'s</legend>
													<div class="cluster">
														{#each p.seats.slice(0, 4) as s (s.serviceId + s.slot)}
															{@const key = `${formId}|${s.serviceId}|${s.slot}`}
															<ChoiceChip
																type="radio"
																name="want"
																value="{s.serviceId}|{s.slot}"
																label="{shortDate(s.date)}, {s.job}"
																checked={pick?.key === key}
																onchange={() =>
																	(pick = {
																		key,
																		form: formId,
																		summary: `Ask ${p.name}: you take ${s.job} on ${shortDate(s.date)}, ${p.name} takes ${j.words} on ${shortDate(day.date)}.`
																	})}
															/>
														{/each}
													</div>
												</fieldset>
												<!-- Without scripts there is no docked bar: the row sends itself. -->
												<p class="nojs">
													<Button type="submit" size="sm" variant="secondary">Ask {p.name}</Button>
												</p>
											</form>
										{:else}
											<span class="fine">Nothing of theirs you could take in return.</span>
										{/if}
									</li>
								{/each}
							</RowList>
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
			<Card title="Your swaps" sem="cover" pad={data.mine.length ? 'flush' : 'line'}>
				{#if data.mine.length === 0}
					<p class="fine">Nothing offered yet.</p>
				{:else}
					<RowList>
						{#each data.mine as m (m.id)}
							<li animate:listFlip in:appear out:leave>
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
										<form method="POST" action="?/withdraw" use:busyEnhance={{ toast: true }}>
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
