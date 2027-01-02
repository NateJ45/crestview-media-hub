<script lang="ts">
	// Who could take a place, in one list (DESIGN.md "Service page"). With one place (open, or held
	// and being changed) each person has "Put on" and, where an ask exists, "Ask". With several open
	// places of the same job each person has a tick, as many ticks as there are places, and one
	// button puts them all on. People who are free and trained come first (or a line that says nobody
	// is), then those free and still learning; everyone else on the team is under them with the reason
	// in words (away, busy, said no), still a leader's to choose. Whoever nobody has started training
	// for the job can't go on it, so they are named in one line with no button, beside the way to change
	// that. A person is two lines: the name, then "Learning. Last on Dec 24". A short list shows them all
	// at once; a long one folds the last part and gets a field to find a name.
	// Every button posts a write that already exists (`fillNow`, `slot`, `bandSlot`, `ask`,
	// `withdraw`, `putOn`) with the person the page saw as `expected`, and every change has an Undo
	// that is the same write back. Used by the service page's panel, Many weeks', the Services list's
	// and My Schedule's "Needs you" (`FillPlace`).
	// A team that keeps the same people all day ("Different people at each service" off) also offers
	// the same job at the day's other services, ticked to start with, in the one write and one Undo.
	import Icon from '#lib/components/Icon.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import { toast } from '#lib/toast.svelte.js';
	import { namesInWords } from '#lib/who-can.js';
	import { jobName, serviceIdOf, serviceName } from '#lib/catalog.js';
	import { bandTypeOf } from '#lib/band.js';
	import {
		followPicks,
		otherServiceSeats,
		placeOf,
		putOnWords,
		type LeadCandidate,
		type LeadSeat,
		type PutOn
	} from '#lib/service-lead.js';
	import { postLead, saidAndTold } from './lead-post.js';
	import PanelFoot from './PanelFoot.svelte';
	import { putInSeat } from './seat-write.js';

	let {
		seats,
		all = {},
		path,
		on = '',
		quick = false,
		ondone
	}: {
		/** One place, or every open place of one job on one service. */
		seats: LeadSeat[];
		/** Every place this leader may fill that day, to find the same job at the other services. */
		all?: Record<string, LeadSeat>;
		/** The service page the writes go to, when this is opened from another page (Many weeks). */
		path?: string;
		/** "Bass, Sun, Jan 3": said when someone is put on, where the page does not show the name. */
		on?: string;
		/** The page takes a filled job off its own list, so nobody waits here for its new data. */
		quick?: boolean;
		/** A change went in (the panel or sheet closes); `filled`: how many of `seats` have someone now. */
		ondone: (filled?: number) => void;
	} = $props();

	const uid = $props.id();
	const seat = $derived(seats[0]);
	const many = $derived(seats.length > 1);
	const canAsk = $derived(!!seat.slot && !seat.own && !seat.person);
	const asked = $derived(new Set(seats.flatMap((s) => (s.ask ? [s.ask.asked] : []))));
	const asks = $derived(seats.filter((s) => s.ask));
	/** A name to find, once the list is too long to scan. */
	let find = $state('');
	/** Up to a dozen people are all there to read, with why some are not suggested. */
	const long = $derived(seat.candidates.length + seat.others.length > 12);
	const match = (p: { label: string }) =>
		!find.trim() || p.label.toLowerCase().includes(find.trim().toLowerCase());
	const ready = $derived(seat.candidates.filter((c) => !c.learning && match(c)));
	const learning = $derived(seat.candidates.filter((c) => c.learning && match(c)));
	const untrained = $derived((seat.untrained ?? []).filter((n) => match({ label: n })));
	const job = $derived(seat.slot ? (placeOf(seat)?.job ?? '') : '');

	const others = $derived(otherServiceSeats(all, seats));
	const otherNames = $derived([
		...new Set(
			others.map((s) => {
				const { part } = placeOf(s)!;
				return serviceName(serviceIdOf(s.band ? bandTypeOf(part) : part));
			})
		)
	]);
	let allDay = $state(true);
	const followed = (people: string[]) => (allDay ? followPicks(others, people) : []);

	const reload = $derived(quick ? ('after' as const) : true);
	let busy = $state(false);
	let problem = $state('');
	let ticked = $state<string[]>([]);
	const full = $derived(ticked.length >= seats.length);
	const tick = (name: string) =>
		(ticked = ticked.includes(name) ? ticked.filter((n) => n !== name) : [...ticked, name]);

	async function write(person: string, said: string) {
		if (person && followed([person]).length) return putOn([person]);
		busy = true;
		problem = '';
		const r = await putInSeat(seat, person, said, path, reload);
		busy = false;
		if (r.ok) ondone(person ? 1 : 0);
		else problem = r.message;
	}

	function putAll() {
		// Someone filled or closed a place meanwhile: the leader picks again from what is left.
		if (ticked.length > seats.length) {
			ticked = ticked.slice(0, seats.length);
			problem = 'There are fewer places now. Check who is picked.';
			return;
		}
		return putOn(ticked);
	}

	async function putOn(people: string[]) {
		busy = true;
		problem = '';
		const team = seat.team;
		const more = followed(people);
		const picks = [...people.map((person, i) => ({ seat: seats[i], person })), ...more].map(
			({ seat: s, person }) => ({ rowId: s.rowId, slot: s.slot ?? '', band: s.band, person })
		);
		const r = await postLead('putOn', { team, picks: JSON.stringify(picks) }, path, reload);
		busy = false;
		if (!r.ok) return void (problem = r.message);
		const done = (r.data.suggested as { done?: PutOn[] } | undefined)?.done ?? [];
		ondone(people.length);
		toast.show({
			message: saidAndTold(r.message, r),
			tone: 'ok',
			undo: async () => {
				const u = await postLead('undoSuggest', { team, done: JSON.stringify(done) }, path);
				if (!u.ok) throw new Error(u.message);
			}
		});
	}

	async function ask(person: string) {
		const s = seats.find((x) => !x.ask) ?? seat;
		busy = true;
		problem = '';
		const r = await postLead('ask', { id: s.rowId, slot: s.slot!, person }, path, reload);
		busy = false;
		if (!r.ok) return void (problem = r.message);
		ondone();
		toast.show({ message: r.message || `Asked ${person}.`, tone: 'ok' });
	}

	async function withdraw(s: LeadSeat) {
		if (!s.ask) return;
		busy = true;
		problem = '';
		const r = await postLead('withdraw', { request: s.ask.id, key: s.key }, path);
		busy = false;
		if (!r.ok) problem = r.message;
		else ondone();
	}
</script>

{#snippet row(p: { name: string; label: string }, why: string, anyway: boolean)}
	<li>
		{#if many}
			<label class="pick" class:off={full && !ticked.includes(p.name)}>
				<input
					type="checkbox"
					checked={ticked.includes(p.name)}
					disabled={busy || (full && !ticked.includes(p.name))}
					onchange={() => tick(p.name)}
				/>
				<span class="who">
					<span class="name">{p.label}</span>
					<span class="why" class:no={anyway}>{why}</span>
				</span>
			</label>
		{:else}
			<div class="who">
				<span class="name">{p.label}</span>
				<span class="why" class:no={anyway}>{why}</span>
			</div>
		{/if}
		<div class="acts">
			{#if canAsk && !anyway && !asked.has(p.name)}
				<Button variant="quiet" size="sm" disabled={busy} onclick={() => ask(p.name)}>
					Ask<span class="visually-hidden"> {p.label}</span>
				</Button>
			{/if}
			{#if !many}
				<Button
					variant={anyway ? 'quiet' : 'secondary'}
					size="sm"
					disabled={busy}
					onclick={() => write(p.name, `${p.label} is on ${on || 'it now'}.`)}
				>
					{anyway ? 'Put on anyway' : 'Put on'}<span class="visually-hidden">, {p.label}</span>
				</Button>
			{/if}
		</div>
	</li>
{/snippet}

{#snippet group(id: string, words: string, people: LeadCandidate[])}
	<section>
		<h3 class="head" id="{uid}-{id}">{words}</h3>
		<ul class="people" aria-labelledby="{uid}-{id}">
			{#each people as c (c.name)}
				{@render row(c, [...c.why, ...c.warnings].join('. '), false)}
			{/each}
		</ul>
	</section>
{/snippet}

<div class="fill">
	{#each asks as s (s.key)}
		<p class="asked">
			Asked {s.ask!.asked}. Waiting for an answer.
			<Button variant="quiet" size="sm" disabled={busy} onclick={() => withdraw(s)}>
				Take back the ask
			</Button>
		</p>
	{/each}

	{#if long}
		<input
			class="input find"
			type="search"
			placeholder="Find a name"
			aria-label="Find a name"
			bind:value={find}
		/>
	{/if}

	{#if many}
		<p class="count" aria-live="polite">{ticked.length} of {seats.length} picked</p>
	{/if}
	{#if ready.length}
		{@render group('free', seat.band ? 'Free, and plays this' : 'Free and trained', ready)}
	{:else if learning.length && !find.trim()}
		<p class="none">{seat.band ? 'Nobody who plays this is free.' : 'Nobody trained is free.'}</p>
	{/if}
	{#if learning.length}
		{@render group('learn', 'Free, still learning', learning)}
	{/if}
	{#if !ready.length && !learning.length}
		<p class="none">
			{find.trim() ? 'No one by that name is free.' : 'Nobody trained for this is free that day.'}
		</p>
	{/if}

	{#if otherNames.length}
		<label class="pick day">
			<input type="checkbox" bind:checked={allDay} disabled={busy} />
			<span>Also put them on at {otherNames.join(' and ')}, if they are free</span>
		</label>
	{/if}

	{#if problem}<p class="problem" role="alert">{problem}</p>{/if}

	{#if seat.others.length}
		<details class="others" open={!long || !!find.trim() || !seat.candidates.length}>
			<summary>
				{seat.own ? 'Also trained' : 'Everyone else on the team'} ({seat.others.length})
				<span class="chev"><Icon name="chevron" size={16} /></span>
			</summary>
			<ul class="people">
				{#each seat.others.filter(match) as o (o.name)}
					{@render row(o, o.why, true)}
				{/each}
			</ul>
		</details>
	{/if}

	{#if untrained.length}
		<div class="untrained">
			<p>Not trained for {jobName(job)} yet: {namesInWords(untrained)}.</p>
			<a class="tap-hit" href="/my/team/people?open={encodeURIComponent(job)}">
				Change who can do {jobName(job)}
			</a>
		</div>
	{/if}

	{#if many}
		<PanelFoot>
			<Button variant="primary" full disabled={busy || !ticked.length} onclick={putAll}>
				{ticked.length ? putOnWords(ticked.length) : 'Pick people above'}
			</Button>
		</PanelFoot>
	{:else if seat.person}
		<div class="clear">
			<Button
				variant="danger"
				size="sm"
				disabled={busy}
				onclick={() => write('', 'Place left open.')}
			>
				Leave this place open
			</Button>
		</div>
	{/if}
</div>

<style>
	.fill {
		display: grid;
		gap: var(--s-3);
	}
	.head {
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.untrained {
		display: grid;
		justify-items: start;
		gap: var(--s-1);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.untrained p {
		margin: 0;
	}
	.untrained a {
		padding-block: var(--s-1);
		color: var(--acc);
	}
	.count {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.find {
		width: 100%;
	}
	.people {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.people li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-height: var(--row-table);
		padding: var(--s-1) 0;
		border-top: 1px solid var(--ln);
	}
	.pick {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
		min-height: var(--btn-h);
		cursor: pointer;
	}
	.pick.off {
		cursor: default;
	}
	.pick input {
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		margin: 0;
		accent-color: var(--btn);
	}
	.who {
		display: grid;
		min-width: 0;
	}
	.name {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.why {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.why.no {
		color: var(--warn);
	}
	.acts {
		display: flex;
		flex-shrink: 0;
		gap: var(--s-1);
	}
	.none,
	.asked {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-base);
	}
	.problem {
		margin: 0;
		color: var(--bad);
		font-size: var(--t-sm);
	}
	.others summary {
		min-height: var(--row-table);
		display: flex;
		align-items: center;
		gap: var(--s-2);
		cursor: pointer;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.others .name {
		font-weight: var(--w-regular);
	}
	.clear {
		padding-top: var(--s-2);
		border-top: 1px solid var(--ln);
	}
	.chev {
		display: inline-grid;
		color: var(--ink3);
	}
	.others[open] .chev {
		transform: rotate(90deg);
	}
</style>
