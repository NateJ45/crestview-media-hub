<script lang="ts">
	// The band desk's Schedule (docs/DESIGN.md "Band desk"): the next eight Sundays, each service
	// seat by seat. From 1024px a grid (services across, seats down, the first column stays put);
	// below it one Sunday at a time as a list. A seat opens a pick list: people who play that
	// position first, each with neutral warning words that never block the save. Every save is one
	// guarded write; Undo is the same write the other way round.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import {
		Button,
		Card,
		EmptyState,
		Field,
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
	import { withReasons } from '#lib/whos-away.js';
	import RowSelect from '#lib/components/admin/RowSelect.svelte';
	import Switch from '#lib/components/ui/Switch.svelte';
	import { saveDetails, setNeeded, setSeat } from '#lib/band-client.js';
	import RecordAnswer from '#lib/components/service/RecordAnswer.svelte';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtDay } from '../../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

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
	// The wide grid shows every Sunday: `?day=` (a notice's "Open the Schedule") brings that
	// Sunday's column into view and puts focus on its heading (flow audit package 5).
	onMount(() => {
		if (!day) return;
		const th = document.getElementById(`band-day-${day}`);
		if (!th || !th.offsetParent) return;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		th.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm ? 'auto' : 'smooth' });
		th.focus({ preventScroll: true });
	});

	const factServices: FactService[] = $derived(
		data.services.map((s) => ({ key: s.key, date: s.date, seats: s.seats }))
	);
	// A person off the Roster is shown by first name and last initial from their sign-in.
	const nameOf = (person: string) =>
		data.labels[person] ?? data.addable.find((a) => a.key === person)?.label ?? person;
	const awayOf = (rota: string) => data.away.filter((a) => a.person === rota);
	const memberOf = (rota: string) => data.members.find((m) => m.rota === rota);
	// Who is away on a Sunday, by first name: shown to the people who plan the band only (the load
	// sends away dates to nobody else), and only band members.
	const awayOn = (date: string) => [
		...new Set(
			data.members
				.filter((m) => awayOf(m.rota).some((a) => covers(a, date)))
				.map((m) =>
					withReasons([nameOf(m.rota)], { [nameOf(m.rota)]: data.awayWhy?.[date]?.[m.rota] ?? '' })
				)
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

	// A seat is a select on the seat: people who play the position first, each with their level in
	// words and any neutral warning words (never blocking), then "Open". Saved on the pick.
	const LEVEL_ORDER: Record<string, number> = { leads: 0, plays: 1, learning: 2 };
	function seatOptions(s: Service, seat: Seat) {
		const list = data.members
			.map((m) => ({
				rota: m.rota,
				level: (m.skills[seat.positionId] ?? null) as SkillLevel | null,
				warnings: warningsFor(s, seat, m.rota)
			}))
			.sort(
				(a, b) =>
					(a.level ? LEVEL_ORDER[a.level] : 3) - (b.level ? LEVEL_ORDER[b.level] : 3) ||
					a.rota.localeCompare(b.rota)
			);
		const out = [
			{ value: '', label: seat.optional ? 'Open, optional' : 'Open' },
			...list.map((c) => ({
				value: c.rota,
				label: `${nameOf(c.rota)}, ${c.level ? SKILL_LABELS[c.level] : 'not marked for this'}${c.warnings
					.filter((w) => w.kind !== 'position')
					.map((w) => `, ${w.word}`)
					.join('')}`
			}))
		];
		// The worship team who are not on the band yet: picking one puts them on it and in the seat.
		for (const a of data.addable)
			out.push({ value: a.key, label: `${a.label}, not on the band yet` });
		// Someone who holds it but is no longer on the band still shows, so the select tells the truth.
		if (seat.person && !out.some((o) => o.value === seat.person))
			out.push({ value: seat.person, label: nameOf(seat.person) });
		return out;
	}
	function pickSeat(s: Service, seat: Seat, person: string) {
		const words = seatWords(seat.positionId, seat.seat);
		return setSeat({
			serviceKey: s.key,
			positionId: seat.positionId,
			seat: seat.seat,
			was: seat.person,
			person,
			version: String(seat.version),
			words: person ? `${nameOf(person)} is on ${words}.` : `${words} left open.`
		});
	}
	const serviceVersion = (key: string) => () => serviceOf(key)?.version ?? 0;
	const toggleNeeded = (s: Service, on: boolean) =>
		setNeeded(
			s.key,
			on,
			serviceVersion(s.key),
			on
				? `The band is needed for ${fmtDay(s.date)}, ${label(s)}.`
				: `No band for ${fmtDay(s.date)}, ${label(s)}.`
		);

	// Details of one service.
	let detailKey = $state('');
	let detailOpen = $state(false);
	const detail = $derived(data.services.find((s) => s.key === detailKey));
	function openDetail(s: Service) {
		detailKey = s.key;
		detailOpen = true;
	}
</script>

{#snippet seatButton(s: Service, seat: Seat)}
	{@const ws = seat.person ? warningsFor(s, seat, seat.person) : []}
	{#if data.canManage}
		<div class="band-seat-cell">
			{#key `${seat.person}|${seat.version}`}
				<RowSelect
					value={seat.person}
					label="{posName(seat.positionId)}{seat.seat > 1 ? ` ${seat.seat}` : ''}, {label(
						s
					)}, {fmtDay(s.date)}"
					options={seatOptions(s, seat)}
					on={!!seat.person}
					onpick={(v) => pickSeat(s, seat, v)}
				/>
			{/key}
			{#if seat.state}
				<!-- The person's answer, in the lamp words (semantics.ts): Confirmed, Not yet, Can't make it. -->
				<StatusChip state="state-{seat.state}" />
			{/if}
			{#if seat.record?.reason || seat.record?.suggested}
				<Button variant="quiet" size="sm" type="button" onclick={() => openDetail(s)}>
					See why<span class="visually-hidden">, {nameOf(seat.person)}, {fmtDay(s.date)}</span>
				</Button>
			{/if}
			{#each ws.filter((w) => w.kind !== 'position') as w (w.kind)}
				<StatusChip state="state-check" label={w.word} />
			{/each}
		</div>
	{:else}
		<div class="band-seat held">
			{#if seat.person}
				<span class="band-who">{nameOf(seat.person)}</span>
				{#if seat.state}<StatusChip state="state-{seat.state}" />{/if}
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
		</div>
	{/if}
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
		{#if data.canAddSpecial}
			<Button variant="quiet" href="/my/schedule?add=1" icon="plus">Add a service</Button>
		{/if}
	{/snippet}
</AdminHeader>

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
		<div class="band-wide" data-tour="band-schedule">
			<Table caption="Band schedule, seat by seat">
				<thead>
					<tr>
						<th scope="col">Seat</th>
						{#each needed as s (s.key)}
							<th
								scope="col"
								id={needed.find((x) => x.date === s.date) === s ? `band-day-${s.date}` : undefined}
								tabindex="-1"
								class:picked={s.date === day}
							>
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
							<Button
								variant="secondary"
								size="sm"
								type="button"
								onclick={() => toggleNeeded(s, true)}
							>
								Needs a band
								<span class="visually-hidden">, {fmtDay(s.date)}, {label(s)}</span>
							</Button>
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
					<Button
						variant="secondary"
						size="sm"
						type="button"
						onclick={() =>
							setSeat({
								serviceKey: x.serviceKey,
								positionId: x.positionId,
								seat: x.seat,
								was: '',
								person: x.person,
								version: versionOf(x.serviceKey, x.positionId, x.seat),
								words: `${nameOf(x.person)} is on ${seatWords(x.positionId, x.seat)}.`
							})}
					>
						Accept
						<span class="visually-hidden">
							, {nameOf(x.person)} for {seatWords(x.positionId, x.seat)}, {fmtDay(x.date)}
						</span>
					</Button>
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
	subtitle="Answers, call time, rehearsal and notes"
>
	{#if detail}
		{@const d = detail}
		{@const answers = d.seats.filter((x) => x.person && x.record)}
		<div class="stack">
			{#if answers.length}
				<ul class="ui-list" aria-label="Answers">
					{#each answers as x (x.slotId)}
						<li class="band-answer">
							<span class="band-line">
								<span class="band-pos">{seatWords(x.positionId, x.seat)}</span>
								<span class="band-who">{nameOf(x.person)}</span>
								{#if x.state}<StatusChip state="state-{x.state}" />{/if}
							</span>
							{#if x.record?.reason}<p class="adm-meta">Reason: {x.record.reason}</p>{/if}
							{#if x.record?.suggested}
								<p class="adm-meta">They suggested {x.record.suggested}.</p>
							{/if}
							<RecordAnswer
								fold
								name={nameOf(x.person).split(/\s+/)[0]}
								answer={x.state === 'cant' ? 'no' : x.state === 'confirmed' ? 'yes' : ''}
								kind="band"
								fields={{
									serviceKey: d.key,
									positionId: x.positionId,
									seat: String(x.seat),
									person: x.person
								}}
								info={x.record!}
								path="/my/schedule/{d.date}"
							/>
						</li>
					{/each}
				</ul>
			{/if}
			{#key d.version}
				<Switch
					box
					checked={d.needed}
					label="The band is needed"
					onchange={(on) => toggleNeeded(d, on)}
				/>
			{/key}
			<form
				class="stack"
				onsubmit={(e) => {
					e.preventDefault();
					const f = new FormData(e.currentTarget);
					saveDetails({
						serviceKey: d.key,
						version: String(serviceVersion(d.key)()),
						...(d.needed ? { needed: 'yes' } : {}),
						callTime: String(f.get('callTime') ?? ''),
						rehearsalAt: String(f.get('rehearsalAt') ?? ''),
						notes: String(f.get('notes') ?? '')
					});
				}}
			>
				<Field
					id="band-call"
					name="callTime"
					label="Call time"
					value={d.callTime}
					max={60}
					optional
				/>
				<Field
					type="textarea"
					id="band-rehearsal"
					name="rehearsalAt"
					label="Rehearsal"
					hint="When and where, in your own words."
					value={d.rehearsalAt}
					rows={2}
					max={200}
					optional
				/>
				<Field
					type="textarea"
					id="band-notes"
					name="notes"
					label="Notes"
					value={d.notes}
					rows={3}
					max={400}
					optional
				/>
				<Button type="submit">Save</Button>
			</form>
		</div>
	{/if}
</Sheet>
