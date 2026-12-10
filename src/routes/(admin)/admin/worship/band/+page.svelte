<script lang="ts">
	// The band desk's Schedule (docs/DESIGN.md "Band desk"): the next eight Sundays, each service
	// seat by seat. From 1024px a grid (services across, seats down, the first column stays put);
	// below it one Sunday at a time as a list. A seat opens a pick list: people who play that
	// position first, each with neutral warning words that never block the save. Every save is one
	// guarded write; Undo is the same write the other way round.
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import {
		Button,
		Card,
		EmptyState,
		Field,
		Hidden,
		Sheet,
		StatusChip,
		Table
	} from '#lib/components/ui/index.js';
	import {
		SERVICE_KIND_LABELS,
		SKILL_LABELS,
		factsFor,
		needsShort,
		slotWarnings,
		type FactService,
		type SkillLevel
	} from '#lib/band.js';
	import { covers } from '#lib/away-dates.js';
	import { draftBand } from '#lib/band-draft.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtDay } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Service = (typeof data.services)[number];
	type Seat = Service['seats'][number];

	const posName = (id: string) => data.positions.find((p) => p.id === id)?.name ?? 'Seat';
	const label = (s: Service) => (s.name ? s.name : SERVICE_KIND_LABELS[s.kind]);
	const needed = $derived(data.services.filter((s) => s.needed));
	const notNeeded = $derived(data.services.filter((s) => !s.needed));
	const dates = $derived([...new Set(data.services.map((s) => s.date))]);
	// `?day=` (from the band rota's Change link) opens on that Sunday; read in the page, never the load.
	let day = $state(page.url.searchParams.get('day') ?? '');
	const shownDay = $derived(dates.includes(day) ? day : (dates[0] ?? ''));
	const dayIdx = $derived(dates.indexOf(shownDay));

	const factServices: FactService[] = $derived(
		data.services.map((s) => ({ key: s.key, date: s.date, seats: s.seats }))
	);
	// A person off the Roster is shown by first name and last initial from their sign-in.
	const nameOf = (person: string) => data.labels[person] ?? person;
	const awayOf = (rota: string) => data.away.filter((a) => a.person === rota);
	const memberOf = (rota: string) => data.members.find((m) => m.rota === rota);
	// Who is away on a Sunday, by first name: shown to the people who plan the band only (the load
	// sends away dates to nobody else), and only band members.
	const awayOn = (date: string) => [
		...new Set(
			data.members
				.filter((m) => awayOf(m.rota).some((a) => covers(a, date)))
				.map((m) => nameOf(m.rota))
		)
	];

	// The draft helper: a preview worked out from what the page already holds. Accepting one is the
	// ordinary guarded seat write, so nothing here has a path of its own.
	let draftOpen = $state(false);
	const draft = $derived(
		data.canManage
			? draftBand({
					services: data.services.map((s) => ({
						key: s.key,
						date: s.date,
						needed: s.needed,
						seats: s.seats
					})),
					people: data.members,
					away: data.away
				})
			: { suggestions: [], gaps: [] }
	);
	const draftDates = $derived([
		...new Set([...draft.suggestions, ...draft.gaps].map((x) => x.date))
	]);
	const seatWords = (positionId: string, seat: number) =>
		`${posName(positionId)}${seat > 1 ? ` ${seat}` : ''}`;
	const serviceOf = (key: string) => data.services.find((s) => s.key === key);
	const versionOf = (key: string, positionId: string, seat: number) =>
		String(
			serviceOf(key)?.seats.find((x) => x.positionId === positionId && x.seat === seat)?.version ??
				''
		);

	function warningsFor(s: Service, seat: Seat, rota: string) {
		const m = memberOf(rota);
		if (!m) return [];
		const svc = factServices.find((f) => f.key === s.key);
		if (!svc) return [];
		return slotWarnings(
			factsFor({
				person: m,
				service: svc,
				positionId: seat.positionId,
				seat: seat.seat,
				services: factServices,
				away: awayOf(rota)
			})
		);
	}

	// The grid's rows: every seat any shown service has, in position order.
	const rows = $derived.by(() => {
		const out: { positionId: string; seat: number }[] = [];
		const seen = new Set<string>();
		for (const p of data.positions) {
			const most = Math.max(
				0,
				...needed.flatMap((s) => s.seats.filter((x) => x.positionId === p.id).map((x) => x.seat))
			);
			for (let n = 1; n <= most; n++) {
				const k = `${p.id}|${n}`;
				if (!seen.has(k)) out.push({ positionId: p.id, seat: n });
				seen.add(k);
			}
		}
		return out;
	});
	const seatOf = (s: Service, positionId: string, n: number) =>
		s.seats.find((x) => x.positionId === positionId && x.seat === n);

	// The pick list.
	let pick = $state<{ serviceKey: string; positionId: string; seat: number } | null>(null);
	let pickOpen = $state(false);
	const pickService = $derived(data.services.find((s) => s.key === pick?.serviceKey));
	const pickSeat = $derived(
		pickService && pick ? seatOf(pickService, pick.positionId, pick.seat) : undefined
	);
	const LEVEL_ORDER: Record<string, number> = { leads: 0, plays: 1, learning: 2 };
	const candidates = $derived.by(() => {
		if (!pick || !pickService || !pickSeat) return [];
		return data.members
			.map((m) => ({
				rota: m.rota,
				level: (m.skills[pick!.positionId] ?? null) as SkillLevel | null,
				warnings: warningsFor(pickService, pickSeat, m.rota)
			}))
			.sort(
				(a, b) =>
					(a.level ? LEVEL_ORDER[a.level] : 3) - (b.level ? LEVEL_ORDER[b.level] : 3) ||
					a.rota.localeCompare(b.rota)
			);
	});
	function open(s: Service, seat: Seat) {
		if (!data.canManage) return;
		pick = { serviceKey: s.key, positionId: seat.positionId, seat: seat.seat };
		pickOpen = true;
	}

	// Details of one service.
	let detailKey = $state('');
	let detailOpen = $state(false);
	const detail = $derived(data.services.find((s) => s.key === detailKey));
	function openDetail(s: Service) {
		detailKey = s.key;
		detailOpen = true;
	}
	const closeAfter = (close: () => void) => () => async (o: { update: () => Promise<void> }) => {
		await o.update();
		close();
	};
</script>

{#snippet seatButton(s: Service, seat: Seat)}
	{@const ws = seat.person ? warningsFor(s, seat, seat.person) : []}
	<button
		type="button"
		class="band-seat"
		class:held={!!seat.person}
		disabled={!data.canManage}
		onclick={() => open(s, seat)}
	>
		<!-- The visible words lead the name (WCAG 2.5.3); the context follows, read but not shown. -->
		{#if seat.person}
			<span class="band-who">{nameOf(seat.person)}</span>
			{#each ws as w (w.kind)}
				<StatusChip state="state-check" label={w.word} />
			{/each}
		{:else}
			<StatusChip
				state="state-needed"
				variant="dashed"
				label={seat.optional ? 'Open, optional' : 'Open'}
			/>
		{/if}
		<span class="visually-hidden">
			, {posName(seat.positionId)}{seat.seat > 1 ? ` ${seat.seat}` : ''}, {label(s)}, {fmtDay(
				s.date
			)}
		</span>
	</button>
{/snippet}

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">{needed.length} services with a band in the next eight weeks</span>
	{/snippet}
	{#snippet actions()}
		{#if data.canManage && needed.length}
			<Button variant="secondary" type="button" onclick={() => (draftOpen = true)}>
				Suggest people
			</Button>
		{/if}
	{/snippet}
</AdminHeader>

{#if form?.message}
	<div class="cluster receipt" role="status">
		<span>{form.message}</span>
		{#if form.undo}
			<form method="POST" action="?/slot" use:enhance class="cluster tight">
				<Hidden
					fields={{
						serviceKey: form.undo.serviceKey,
						positionId: form.undo.positionId,
						seat: String(form.undo.seat),
						person: form.undo.person,
						expected: form.undo.expected,
						undo: 'yes'
					}}
				/>
				<Button variant="quiet" size="sm" type="submit">Undo</Button>
			</form>
		{/if}
	</div>
{/if}

{#if !data.canManage}
	<p class="adm-meta">You can see the band's plan here. A worship leader changes it.</p>
{/if}

{#if !data.services.length}
	<Card title="Next eight weeks">
		<EmptyState title="No Sundays in the Schedule yet" icon="calendar">
			The band's services appear here once the AV Schedule has the Sundays.
		</EmptyState>
	</Card>
{:else}
	{#if needed.length}
		<p class="adm-meta">
			A Sunday is short when it has no one to lead (a worship leader or lead vocal), no voice or no
			rhythm instrument.
		</p>
		<div class="band-wide" data-tour="band-schedule">
			<Table caption="Band schedule, seat by seat">
				<thead>
					<tr>
						<th scope="col">Seat</th>
						{#each needed as s (s.key)}
							<th scope="col">
								<span class="band-head">{fmtDay(s.date)}</span>
								<span class="band-sub">{label(s)}</span>
								{#if s.warnings.length}
									<StatusChip
										state="state-check"
										label={`Short: ${needsShort(s.warnings.map((w) => w.word)).join(', ')}`}
									/>
								{/if}
								{#if data.canManage}
									<Button variant="quiet" size="sm" type="button" onclick={() => openDetail(s)}>
										Details
									</Button>
								{/if}
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each rows as r (`${r.positionId}|${r.seat}`)}
						<tr>
							<th scope="row">{posName(r.positionId)}{r.seat > 1 ? ` ${r.seat}` : ''}</th>
							{#each needed as s (s.key)}
								{@const seat = seatOf(s, r.positionId, r.seat)}
								<td>
									{#if seat}
										{@render seatButton(s, seat)}
									{:else}
										<span class="adm-muted">No seat</span>
									{/if}
								</td>
							{/each}
						</tr>
					{/each}
					{#if data.canManage}
						<tr>
							<th scope="row">Away</th>
							{#each needed as s (s.key)}
								{@const gone = awayOn(s.date)}
								<td>
									{#if gone.length}
										<span class="band-away">{gone.join(', ')}</span>
									{:else}
										<span class="adm-muted">Nobody</span>
									{/if}
								</td>
							{/each}
						</tr>
					{/if}
				</tbody>
			</Table>
		</div>

		<div class="band-narrow stack">
			<div class="cluster">
				<Button
					variant="secondary"
					size="sm"
					type="button"
					disabled={dayIdx <= 0}
					onclick={() => (day = dates[dayIdx - 1])}
				>
					Earlier
				</Button>
				<Field
					type="select"
					id="band-day"
					label="Sunday"
					hideLabel
					value={shownDay}
					onchange={(e: Event) => (day = (e.currentTarget as HTMLSelectElement).value)}
					options={dates.map((d) => ({ value: d, label: fmtDay(d) }))}
				/>
				<Button
					variant="secondary"
					size="sm"
					type="button"
					disabled={dayIdx >= dates.length - 1}
					onclick={() => (day = dates[dayIdx + 1])}
				>
					Later
				</Button>
			</div>
			{#each needed.filter((s) => s.date === shownDay) as s (s.key)}
				<Card title={label(s)} figure={fmtDay(s.date)}>
					{#each s.warnings as w (w.kind)}
						<StatusChip state="state-check" label={w.word} />
					{/each}
					{#if s.callTime || s.rehearsalAt}
						<p class="adm-meta">
							{[s.callTime && `Call ${s.callTime}`, s.rehearsalAt].filter(Boolean).join(', ')}
						</p>
					{/if}
					{#if data.canManage}
						{@const gone = awayOn(s.date)}
						<p class="adm-meta">{gone.length ? `Away: ${gone.join(', ')}` : 'Nobody away'}</p>
					{/if}
					{#if s.seats.length}
						<ul class="ui-list">
							{#each s.seats as seat (seat.slotId)}
								<li class="band-line">
									<span class="band-pos">
										{posName(seat.positionId)}{seat.seat > 1 ? ` ${seat.seat}` : ''}
									</span>
									{@render seatButton(s, seat)}
								</li>
							{/each}
						</ul>
					{:else}
						<p class="adm-meta">
							This kind of service has no seats yet. Setup holds the usual band.
						</p>
					{/if}
					{#if data.canManage}
						<Button variant="quiet" size="sm" type="button" onclick={() => openDetail(s)}>
							Details
						</Button>
					{/if}
				</Card>
			{:else}
				<EmptyState title="No band that Sunday" icon="calendar">
					Nothing on this Sunday needs the band. Turn one on below.
				</EmptyState>
			{/each}
		</div>
	{:else}
		<Card title="No band needed yet">
			<EmptyState title="No service needs the band" icon="calendar">
				Turn a service on below and its seats appear.
			</EmptyState>
		</Card>
	{/if}

	{#if notNeeded.length}
		<Card title="Services without a band" figure={String(notNeeded.length)} tour="band-off">
			<ul class="ui-list">
				{#each notNeeded as s (s.key)}
					<li class="band-line">
						<span class="band-pos">{fmtDay(s.date)}, {label(s)}</span>
						{#if data.canManage}
							<form method="POST" action="?/needed" use:enhance>
								<Hidden fields={{ serviceKey: s.key, version: String(s.version), needed: 'yes' }} />
								<Button variant="secondary" size="sm" type="submit">Needs a band</Button>
							</form>
						{:else}
							<StatusChip label="No band" />
						{/if}
					</li>
				{/each}
			</ul>
		</Card>
	{/if}
{/if}

<Sheet
	bind:open={pickOpen}
	title={pick ? `Who plays ${posName(pick.positionId)}` : 'Pick someone'}
	subtitle={pickService ? `${fmtDay(pickService.date)}, ${label(pickService)}` : undefined}
>
	{#if pick && pickSeat}
		{#if !candidates.length}
			<EmptyState title="Nobody is on the band yet" icon="user-plus">
				Add people on the People tab first.
			</EmptyState>
		{/if}
		<ul class="ui-list">
			{#each candidates as c (c.rota)}
				<li>
					<form method="POST" action="?/slot" use:enhance={closeAfter(() => (pickOpen = false))}>
						<Hidden
							fields={{
								serviceKey: pick.serviceKey,
								positionId: pick.positionId,
								seat: String(pick.seat),
								person: c.rota,
								expected: pickSeat.person,
								version: String(pickSeat.version)
							}}
						/>
						<button type="submit" class="band-cand" aria-current={pickSeat.person === c.rota}>
							<span class="band-who">{nameOf(c.rota)}</span>
							<span class="adm-meta">
								{c.level ? SKILL_LABELS[c.level] : 'Not marked for this'}
							</span>
							{#each c.warnings.filter((w) => w.kind !== 'position') as w (w.kind)}
								<StatusChip state="state-check" label={w.word} />
							{/each}
						</button>
					</form>
				</li>
			{/each}
		</ul>
		{#if pickSeat.person}
			<form method="POST" action="?/slot" use:enhance={closeAfter(() => (pickOpen = false))}>
				<Hidden
					fields={{
						serviceKey: pick.serviceKey,
						positionId: pick.positionId,
						seat: String(pick.seat),
						person: '',
						expected: pickSeat.person,
						version: String(pickSeat.version)
					}}
				/>
				<Button variant="secondary" full type="submit">Leave this seat open</Button>
			</form>
		{/if}
	{/if}
</Sheet>

<Sheet
	bind:open={draftOpen}
	title="Suggested band"
	subtitle="People who are free and play the seat, spreading Sundays. Nothing is saved until you accept one."
>
	{#if !draft.suggestions.length && !draft.gaps.length}
		<EmptyState title="Every seat is filled" icon="check">
			No open seats in the next eight weeks.
		</EmptyState>
	{/if}
	{#each draftDates as d (d)}
		<h3 class="band-draft-day">{fmtDay(d)}</h3>
		<ul class="ui-list">
			{#each draft.suggestions.filter((x) => x.date === d) as x (`${x.serviceKey}|${x.positionId}|${x.seat}`)}
				{@const sv = serviceOf(x.serviceKey)}
				<li class="band-line">
					<span class="band-pos">
						{seatWords(x.positionId, x.seat)}{sv ? `, ${label(sv)}` : ''}
					</span>
					<span class="band-who">{nameOf(x.person)}</span>
					<span class="adm-meta">{SKILL_LABELS[x.level]}</span>
					{#each x.warnings as w (w.kind)}
						<StatusChip state="state-check" label={w.word} />
					{/each}
					<form method="POST" action="?/slot" use:enhance>
						<Hidden
							fields={{
								serviceKey: x.serviceKey,
								positionId: x.positionId,
								seat: String(x.seat),
								person: x.person,
								expected: '',
								version: versionOf(x.serviceKey, x.positionId, x.seat)
							}}
						/>
						<Button variant="secondary" size="sm" type="submit">
							Accept
							<span class="visually-hidden">
								, {nameOf(x.person)} for {seatWords(x.positionId, x.seat)}, {fmtDay(x.date)}
							</span>
						</Button>
					</form>
				</li>
			{/each}
			{#each draft.gaps.filter((x) => x.date === d) as g (`${g.serviceKey}|${g.positionId}|${g.seat}`)}
				<li class="band-line">
					<span class="band-pos">{seatWords(g.positionId, g.seat)}</span>
					<StatusChip state="state-needed" variant="dashed" label={g.word} />
				</li>
			{/each}
		</ul>
	{/each}
</Sheet>

<Sheet
	bind:open={detailOpen}
	title={detail ? `${label(detail)}, ${fmtDay(detail.date)}` : 'Service'}
	subtitle="Call time, rehearsal and notes"
>
	{#if detail}
		<form
			method="POST"
			action="?/details"
			use:enhance={closeAfter(() => (detailOpen = false))}
			class="stack"
		>
			<Hidden fields={{ serviceKey: detail.key, version: String(detail.version) }} />
			<Field
				type="checkbox"
				id="band-needed"
				name="needed"
				label="The band is needed"
				checked={detail.needed}
			/>
			<Field
				id="band-call"
				name="callTime"
				label="Call time"
				value={detail.callTime}
				max={60}
				optional
			/>
			<Field
				type="textarea"
				id="band-rehearsal"
				name="rehearsalAt"
				label="Rehearsal"
				hint="When and where, in your own words."
				value={detail.rehearsalAt}
				rows={2}
				max={200}
				optional
			/>
			<Field
				type="textarea"
				id="band-notes"
				name="notes"
				label="Notes"
				value={detail.notes}
				rows={3}
				max={400}
				optional
			/>
			<Button type="submit">Save</Button>
		</form>
	{/if}
</Sheet>
