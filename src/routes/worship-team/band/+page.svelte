<script lang="ts">
	// My Sundays (docs/DESIGN.md "Band pages"): the person's seats with a calm answer each,
	// open seats to offer for, and swaps. Never red: "Not yet" is neutral.
	import { enhance } from '$app/forms';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { Button, Card, EmptyState, Field, Hidden, PageHeader } from '#lib/components/ui/index.js';
	import BandPage from '#lib/components/band/BandPage.svelte';
	import BandTabs from '#lib/components/band/BandTabs.svelte';
	import RehearsalBlock from '#lib/components/band/RehearsalBlock.svelte';
	import { positionName, serviceWords } from '#lib/components/band/band-format.js';
	import { fmtDay } from '#lib/admin-format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let asking = $state<string | null>(null);
	// Replies and offers show at once (DESIGN.md "Saves that show at once"); all D1 only.
	const yes = new Overlay<boolean>();
	const away = new Overlay<boolean>();
	const offered = new Overlay<boolean>();
</script>

<svelte:head><title>Band · My Sundays · Crestview Media &amp; Worship</title></svelte:head>

<BandPage>
	<PageHeader title="Band" lede="Your Sundays with the worship band, and the seats still open." />
	<BandTabs />

	{#if form?.message}<p class="adm-meta" role="status">{form.message}</p>{/if}

	{#if data.inbox && (data.inbox.declines.length || data.inbox.offers.length || data.inbox.swaps.length)}
		<Card title="Waiting on you" label="Waiting on the worship leader">
			<ul class="band-list">
				{#each data.inbox.declines as d (d.serviceKey + d.first + d.positionId)}
					<li>
						<span>
							{d.first} cannot make {fmtDay(d.date)} ({positionName(data.positions, d.positionId)}).
						</span>
						<Button href="/admin/worship/band?day={d.date}" variant="secondary" size="sm">
							Open the Schedule
						</Button>
					</li>
				{/each}
				{#each data.inbox.offers as o (o.slotId + o.first)}
					<li>
						<span>
							{o.first} can do {positionName(data.positions, o.positionId)} on {fmtDay(o.date)}.
						</span>
						<Button href="/admin/worship/band?day={o.date}" variant="secondary" size="sm">
							Open the Schedule
						</Button>
					</li>
				{/each}
				{#each data.inbox.swaps as s (s.id)}
					<li>
						<span>
							{s.first} asks to swap {fmtDay(s.date)} with {s.withFirst}'s {fmtDay(s.withDate)}
							({positionName(data.positions, s.positionId)}).
						</span>
						<form method="POST" action="?/decide" use:enhance class="band-inline">
							<Hidden fields={{ id: String(s.id) }} />
							<Button type="submit" name="answer" value="yes" size="sm">Swap them</Button>
							<Button type="submit" name="answer" value="no" size="sm" variant="secondary">
								Keep as it is
							</Button>
						</form>
					</li>
				{/each}
			</ul>
		</Card>
	{/if}

	{#if !data.onRota}
		<EmptyState title="You are not on the band rota" icon="team">
			The worship leader adds band people. Until then you can still read the band rota.
		</EmptyState>
	{:else if data.seats.length === 0}
		<EmptyState title="No band Sundays yet" icon="calendar">
			When the worship leader puts you on a Sunday, it shows here.
		</EmptyState>
	{:else}
		{#each data.seats as s, i (s.serviceKey + s.slotId)}
			{@const declined = away.shown(s.serviceKey, s.declined)}
			{@const confirmed = yes.shown(s.serviceKey, s.confirmed)}
			<Card
				title={fmtDay(s.date)}
				label={`${fmtDay(s.date)} ${serviceWords(s.kind, s.name)}`}
				tour={i === 0 ? 'band-seat' : undefined}
			>
				<p class="band-lead">
					{positionName(data.positions, s.positionId)}, {serviceWords(s.kind, s.name)}
				</p>
				<dl class="band-facts">
					{#if s.place}<div>
							<dt>Where</dt>
							<dd>{s.place}</dd>
						</div>{/if}
					{#if s.callTime}<div>
							<dt>Arrive by</dt>
							<dd>{s.callTime}</dd>
						</div>{/if}
					{#if s.rehearsalAt && !s.rehearsal}<div>
							<dt>Rehearsal</dt>
							<dd>{s.rehearsalAt}</dd>
						</div>{/if}
					{#if s.notes}<div>
							<dt>Note</dt>
							<dd>{s.notes}</dd>
						</div>{/if}
					{#if s.with.length}
						<div>
							<dt>With you</dt>
							<dd>
								{s.with
									.map((w) => `${w.first} (${positionName(data.positions, w.positionId)})`)
									.join(', ')}
							</dd>
						</div>
					{/if}
				</dl>
				{#if s.rehearsal && !declined}
					<RehearsalBlock
						serviceKey={s.serviceKey}
						rehearsal={s.rehearsal.when}
						items={s.rehearsal.items}
						answer={s.rehearsal.answer}
					/>
				{/if}
				<p class="band-state">
					{declined
						? 'You said you cannot make it.'
						: confirmed
							? 'You are down as there.'
							: 'Not answered yet.'}
				</p>
				<div class="band-inline" data-tour={i === 0 ? 'band-answer' : undefined}>
					{#if declined}
						<form
							method="POST"
							action="?/decline"
							use:busyEnhance={away.enhance(s.serviceKey, false)}
						>
							<Hidden fields={{ serviceKey: s.serviceKey, on: 'no' }} />
							<Button type="submit" variant="secondary">I can make it after all</Button>
						</form>
					{:else}
						<form
							method="POST"
							action="?/confirm"
							use:busyEnhance={yes.enhance(s.serviceKey, !confirmed)}
						>
							<Hidden fields={{ serviceKey: s.serviceKey, on: confirmed ? 'no' : 'yes' }} />
							<Button type="submit" variant={confirmed ? 'secondary' : 'primary'}>
								{confirmed ? 'Take back my yes' : "I'll be there"}
							</Button>
						</form>
						<Button
							variant="secondary"
							onclick={() => (asking = asking === s.serviceKey ? null : s.serviceKey)}
						>
							I can't make it
						</Button>
					{/if}
					<!-- The order is reached from each band Sunday since it left the phone bar (flow audit
					     2026-12-11): the usual order, the same page as Overview's header button. -->
					<Button variant="quiet" icon="list" href="/my/schedule/next?tab=order">
						Order of service
					</Button>
				</div>
				{#if asking === s.serviceKey && !declined}
					<div class="band-sheet">
						<p>
							{#if s.cover.length}
								These people play {positionName(data.positions, s.positionId)} and could cover. The worship
								leader asks them, so you do not need to:
							{:else}
								Nobody else is marked for {positionName(data.positions, s.positionId)} yet. The worship
								leader will still be told.
							{/if}
						</p>
						{#if s.cover.length}
							<ul class="band-chips">
								{#each s.cover as c (c.first)}
									<li>{c.first}{c.notes.length ? ` (${c.notes.join(', ')})` : ''}</li>
								{/each}
							</ul>
						{/if}
						<form
							method="POST"
							action="?/decline"
							use:busyEnhance={away.enhance(s.serviceKey, true, {
								optimistic: () => {
									asking = null;
								}
							})}
						>
							<Hidden fields={{ serviceKey: s.serviceKey, on: 'yes' }} />
							<Button type="submit">Tell the worship leader</Button>
						</form>
					</div>
				{/if}
				{#if s.swapOptions.length && !declined}
					<form method="POST" action="?/swap" use:enhance class="band-swap">
						<Hidden fields={{ slotId: String(s.slotId) }} />
						<Field
							type="select"
							id={`swap-${s.slotId}`}
							name="withSlotId"
							label="Swap with"
							hint="Nothing changes until the worship leader says yes."
							value=""
							options={[
								{ value: '', label: 'Pick a Sunday' },
								...s.swapOptions.map((o) => ({
									value: String(o.slotId),
									label: `${o.first}, ${fmtDay(o.date)}`
								}))
							]}
						/>
						<Button type="submit" variant="secondary">Ask for a swap</Button>
					</form>
				{/if}
			</Card>
		{/each}
	{/if}

	{#if data.swaps.length}
		<Card title="Swaps you asked for">
			<ul class="band-list">
				{#each data.swaps as w (w.id)}
					<li>
						<span>{fmtDay(w.date)} for {fmtDay(w.withDate)}: waiting for the worship leader.</span>
						<form method="POST" action="?/unswap" use:enhance>
							<Hidden fields={{ id: String(w.id) }} />
							<Button type="submit" variant="quiet" size="sm">Withdraw</Button>
						</form>
					</li>
				{/each}
			</ul>
		</Card>
	{/if}

	{#if data.open.length}
		<Card title="Open seats you could fill">
			<ul class="band-list">
				{#each data.open as o (o.slotId)}
					{@const mine = offered.shown(String(o.slotId), o.offered)}
					<li>
						<span>
							{fmtDay(o.date)}, {serviceWords(o.kind, o.name)}: {positionName(
								data.positions,
								o.positionId
							)}
						</span>
						<form
							method="POST"
							action="?/offer"
							use:busyEnhance={offered.enhance(String(o.slotId), !mine)}
						>
							<Hidden fields={{ slotId: String(o.slotId), on: mine ? 'no' : 'yes' }} />
							<Button type="submit" variant={mine ? 'quiet' : 'secondary'} size="sm">
								{mine ? 'Withdraw' : 'I can do this'}
							</Button>
						</form>
					</li>
				{/each}
			</ul>
		</Card>
	{/if}
</BandPage>
