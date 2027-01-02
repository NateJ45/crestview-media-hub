<script lang="ts">
	// The Teams view of the service page (DESIGN.md "Service page"). The services stack in time order
	// under plain headings; each team is a card with its answers counted (yes, waiting and, for that
	// team's leader, can't), its people under the job they do, and an amber line for what is still
	// needed. From 1024px the cards sit side by side; below that they are one row you swipe, with
	// "Earlier team" and "Next team" buttons that do the same. A full service where everyone said
	// yes folds to one line. A leader of a team also gets, on that team's card: how many of a job
	// are needed (minus and plus), Fill, a person's own panel, and the team's menu. Every list and
	// window opens in the page's one panel (`service-panel.svelte.ts`), never another page. Colour
	// is always beside a word. "1 needed" always answers a press: a leader picks somebody, whoever may
	// take it themselves is offered it (`TakePlace`), and anybody else reads who can change it and may
	// write to them (`writeToLeads`), which a name answers too. "3 waiting" answers its leader the same
	// way: who has not answered, to be reminded (`RemindPanel`).
	import { onDestroy, tick } from 'svelte';
	import { page } from '$app/state';
	import {
		Button,
		CountStepper,
		IconButton,
		Menu,
		StatusChip,
		StatusKey,
		WhoCan
	} from '#lib/components/ui/index.js';
	import { contextMenu, type CtxSpec } from '#lib/components/ui/context-menu.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import { can } from '#lib/capabilities.js';
	import { Late } from '#lib/late.svelte.js';
	import { expand } from '#lib/motion.js';
	import { reloadPage } from '#lib/reload.js';
	import {
		dayTitle,
		foldedWords,
		ledBy,
		neededWords,
		placesWords,
		type PageTeam,
		type PeoplePart,
		type PersonSeat,
		type ServiceBlock,
		type TeamCard
	} from '#lib/service-page.js';
	import {
		NEED_MAX,
		bannerWords,
		canStep,
		fewestOf,
		messageWords,
		nudgeWords,
		placeOf,
		stepWords,
		suggestWords,
		type AddJob as AddJobOption,
		type LeadPart,
		type LeadSeat,
		type PutOn,
		type RemindRow
	} from '#lib/service-lead.js';
	import type { OpenJob } from '#lib/server/slot-offers.js';
	import { takeJob } from '#lib/take-job.js';
	import { currentTeamNames, teamNameIn } from '#lib/team-names.js';
	import { toast } from '#lib/toast.svelte.js';
	import { mayDo } from '#lib/who-can.js';
	import { withReasons } from '#lib/whos-away.js';
	import { writeToLeads } from '#lib/write-leads.svelte.js';
	import LatePart from './LatePart.svelte';
	import { postLead, type LeadResult } from './lead-post.js';
	import { servicePanel } from './service-panel.svelte.js';
	import TakePlace from './TakePlace.svelte';

	let {
		people,
		lead = null,
		date = '',
		past = false,
		offers = [],
		onpart,
		profiles = false,
		canAdd = $bindable(false),
		canFill = $bindable(false)
	}: {
		people: PeoplePart;
		/** The streamed leader part: null for anyone who leads nothing here. */
		lead?: Promise<LeadPart | null> | null;
		date?: string;
		/** The day has been: nothing here is waiting for anybody. */
		past?: boolean;
		/** The open places the viewer may take themselves ("You could help with"). */
		offers?: readonly OpenJob[];
		/** Opens "Your part", from the viewer's own row. */
		onpart?: () => void;
		/** The viewer may open people's pages. */
		profiles?: boolean;
		/** There is a job to add (the page's Actions menu reads it). */
		canAdd?: boolean;
		/** There is an open place this leader can fill (the page's P key reads it). */
		canFill?: boolean;
	} = $props();

	// The leader part lands after the page: until then (and for everyone else) the view is read only.
	// After a save the old part stays until the new one is in, so the buttons do not blink away.
	let leadData = $state<LeadPart | null>(null);
	let leadDate = '';
	/** A leader's own panels: their code follows the leader part, so nobody else carries it. */
	const panels = new Late(() => import('./people-panels.js'));
	$effect(() => {
		const p = lead;
		const d = date;
		if (!p || d !== leadDate) leadData = null;
		// Another date: what was put on, and its Undo, belonged to the one before.
		if (d !== leadDate) banner = null;
		leadDate = d;
		p?.then((v) => {
			if (lead !== p) return;
			leadData = v;
			if (v) panels.soon();
		}).catch(() => {});
	});

	let unfolded = $state<Record<string, boolean>>({});
	const openCount = (c: TeamCard) => c.seats.filter((s) => s.mark === 'open' && !s.optional).length;

	/** A card's places under the job they are for, in the card's own order. */
	interface JobGroup {
		job: string;
		tone: string | null;
		on: PersonSeat[];
		open: PersonSeat[];
		all: PersonSeat[];
	}
	function groupsOf(c: TeamCard): JobGroup[] {
		const by: Record<string, JobGroup> = {};
		for (const s of c.seats) {
			const g = (by[s.job] ??= { job: s.job, tone: s.tone, on: [], open: [], all: [] });
			g[s.mark === 'open' ? 'open' : 'on'].push(s);
			g.all.push(s);
		}
		return Object.values(by);
	}

	// ---------- the leader's side ----------
	const SETUP: Record<PageTeam, string> = {
		av: '/my/schedule?view=weeks',
		creative: '/my/schedule?view=weeks',
		band: '/my/schedule?view=weeks'
	};
	const seatOf = (b: ServiceBlock, s: { key: string }) =>
		leadData?.seats[`${b.rowId}|${s.key}`] ?? null;
	const seatsOf = (b: ServiceBlock, list: readonly PersonSeat[]) =>
		list.flatMap((s) => seatOf(b, s) ?? []);
	const cardOf = (b: ServiceBlock, c: TeamCard) => leadData?.cards[`${b.rowId}|${c.team}`] ?? null;
	const where = (b: ServiceBlock) => `${b.title}${b.time ? `, ${b.time}` : ''}`;
	const cantOf = (b: ServiceBlock, c: TeamCard) =>
		seatsOf(
			b,
			c.seats.filter((s) => s.mark === 'open')
		).filter((s) => s.saidNo).length;

	// ---------- a team the viewer does not lead ----------
	const notMine = (c: TeamCard) => !past && !mayDo(page.data.myRoles, 'on', ledBy(c.team));
	const about = (b: ServiceBlock, what: string) => `${what}, ${where(b)}, ${dayTitle(date)}`;
	/** Who can change a place or a name, and a note to them. */
	const whoCan = (from: HTMLElement, b: ServiceBlock, c: TeamCard, what: string) =>
		writeToLeads({ can: 'on', team: ledBy(c.team), about: about(b, what), from });
	/** The place among these that the viewer may take themselves. */
	const offerOf = (b: ServiceBlock, seats: readonly PersonSeat[]) =>
		offers.find(
			(o) => o.serviceId === b.rowId && seats.some((s) => s.mark === 'open' && s.key === o.slot)
		);
	/** "1 needed", pressed: on a job, or on the card's own line for its first open one. */
	async function needed(e: MouseEvent, b: ServiceBlock, c: TeamCard, g?: JobGroup) {
		const from = e.currentTarget as HTMLElement;
		if (notMine(c)) {
			const offer = offerOf(b, g?.open ?? c.seats);
			if (!offer) return whoCan(from, b, c, g?.job ?? c.label);
			offered = { job: offer, team: ledBy(c.team), about: about(b, offer.job) };
			drew = true;
			servicePanel.show({ title: offer.job, subtitle: where(b), body: takeBody });
			return;
		}
		// The leader's part may still be on its way: the press waits for it, it is never lost.
		await Promise.resolve(lead).catch(() => null);
		await tick();
		const at = [...(g ? [g] : []), ...groupsOf(c)].find((x) => seatsOf(b, x.open).length);
		if (at) return fill(b, c, at);
		toast.show({
			message: "The list of people didn't load.",
			tone: 'error',
			link: { label: 'Try again', onclick: () => void reloadPage() }
		});
	}
	let offered = $state.raw<{ job: OpenJob; team: string; about: string } | null>(null);
	let taking = $state('');
	async function take(o: OpenJob) {
		if (taking) return;
		taking = `${o.serviceId}|${o.slot}`;
		await takeJob(o);
		taking = '';
	}
	/** One line for the whole view: the viewer's own team, where it is theirs to see and not change. */
	const ownCard = $derived(people.services.flatMap((b) => b.cards).find((c) => c.yours));

	/** Draws a panel from this view, and shuts it when the view goes. */
	let drew = false;
	const show = (content: Parameters<typeof servicePanel.show>[0]) => {
		drew = true;
		panels.now();
		servicePanel.show(content);
	};
	onDestroy(() => drew && servicePanel.close());
	const done = () => servicePanel.close();

	// What the panel picks for, looked up again as the page refreshes so it is what the hub holds
	// now: one held place ("Change"), or the open places of a job.
	let change = $state('');
	let filling = $state.raw<{ block: string; team: string; job: string } | null>(null);
	const fillJob = $derived.by(() => {
		const b = people.services.find((x) => x.id === filling?.block);
		const c = b?.cards.find((x) => x.team === filling?.team);
		const g = c && groupsOf(c).find((x) => x.job === filling?.job);
		return b && c && g ? { b, c, g } : null;
	});
	const pickSeats = $derived.by(() => {
		if (!fillJob) return leadData?.seats[change] ? [leadData.seats[change]] : [];
		const open = seatsOf(fillJob.b, fillJob.g.open);
		const free = open.filter((s) => !s.person);
		return free.length ? free : open.slice(0, 1);
	});
	function swap(b: ServiceBlock, job: string, seat: LeadSeat, who: string) {
		change = seat.key;
		filling = null;
		show({ title: job, subtitle: `${where(b)}, now ${who}`, body: pickBody });
	}
	/** Fill: every open place of the job at once; a place someone said no to is handled by itself. */
	function fill(b: ServiceBlock, c: TeamCard, g: JobGroup) {
		if (!seatsOf(b, g.open).length) return;
		change = '';
		filling = { block: b.id, team: c.team, job: g.job };
		const line = () => {
			const step = fillJob && stepOf(fillJob.b, fillJob.c, fillJob.g);
			const n = pickSeats.length + (step ? step.n - step.held : 0);
			return [where(b), n > 0 ? neededWords(n) : 'all filled'].join(', ');
		};
		show({ title: g.job, subtitle: line, body: pickBody });
	}

	const first = (n: string) => n.trim().split(/\s+/)[0] ?? '';
	let person = $state<{ b: ServiceBlock; c: TeamCard; s: PersonSeat } | null>(null);
	const personSeat = $derived(person && seatOf(person.b, person.s));
	const also = $derived.by(() => {
		if (!person || !personSeat?.person) return [];
		const held = personSeat.person;
		return people.services.flatMap((b) =>
			b.cards.flatMap((c) =>
				c.seats
					.filter((s) => {
						const x = seatOf(b, s);
						return x && x.key !== personSeat.key && x.person === held && s.mark !== 'open';
					})
					.map((s) => `${s.job}, ${where(b)}`)
			)
		);
	});
	function openPerson(b: ServiceBlock, c: TeamCard, s: PersonSeat) {
		person = { b, c, s };
		const said = s.mark === 'open' ? seatOf(b, s)?.saidNo : '';
		show({ title: said || s.name, subtitle: `${s.job}, ${where(b)}`, body: personBody });
	}

	let sug = $state<{ b: ServiceBlock; c: TeamCard; team: PageTeam } | null>(null);
	const sugRows = $derived.by(() => {
		const now = sug;
		if (!now) return [];
		return now.c.seats.flatMap((s) => {
			const seat = s.mark === 'open' ? seatOf(now.b, s) : null;
			return seat?.pick ? [{ seat, words: `${s.job}, ${now.b.title}` }] : [];
		});
	});
	function suggest(b: ServiceBlock, c: TeamCard, team: PageTeam) {
		sug = { b, c, team };
		show({ title: 'Suggest people', subtitle: `${c.label}, ${where(b)}`, body: suggestBody });
	}

	/** The banner after a suggestion: it stays until you leave the page, with Undo. */
	let banner = $state<{ message: string; done: PutOn[]; team: PageTeam } | null>(null);
	function put(list: PutOn[], told: string) {
		if (sug && list.length)
			banner = {
				message: `${bannerWords(list.length, sug.c.label)} ${told}`.trim(),
				done: list,
				team: sug.team
			};
		done();
	}
	async function undo() {
		if (!banner) return;
		const r = await postLead('undoSuggest', {
			team: banner.team,
			done: JSON.stringify(banner.done)
		});
		// A newer change stopped it: what is left is not ours to put back.
		if (!r.ok) toast.show({ message: r.message, tone: 'error' });
		banner = null;
	}

	// How many of a job are needed on this date. The number moves with the press and is saved behind
	// it, one step at a time (the hub's own rule); pressing on while it saves only moves the goal.
	let goal = $state<Record<string, number>>({});
	const goalKey = (f: Record<string, string>) => [f.id, f.team, f.part, f.job].join('|');
	async function need(f: Record<string, string>, seen: number, to: number) {
		const key = goalKey(f);
		const going = key in goal;
		goal[key] = to;
		if (going) return false;
		// Undo goes to the date it was done on, wherever the leader is by then.
		const at = location.pathname;
		const walk = async (from: number, end: () => number) => {
			let n = from;
			let r: LeadResult = { ok: true, message: '', data: {} };
			while (r.ok && n !== end()) {
				const next = n + Math.sign(end() - n);
				r = await postLead('needed', { ...f, seen: String(n), to: String(next) }, at, false);
				if (r.ok) n = next;
			}
			await reloadPage();
			return { n, r };
		};
		const { n, r } = await walk(seen, () => goal[key]);
		delete goal[key];
		if (n !== seen || !r.ok)
			toast.show({
				message: r.ok ? stepWords(n - seen) : r.message,
				tone: r.ok ? 'ok' : 'error',
				undo:
					n === seen
						? undefined
						: async () => {
								const u = await walk(n, () => seen);
								if (!u.r.ok) throw new Error(u.r.message);
							}
			});
		return r.ok;
	}
	/** The stepper of one job, when the viewer leads it and the date has a number of its own. */
	function stepOf(b: ServiceBlock, c: TeamCard, g: JobGroup) {
		const seats = seatsOf(b, g.all);
		const place = seats.length === g.all.length && seats[0] ? placeOf(seats[0]) : null;
		if (!place || !canStep(seats[0], date)) return null;
		const f = { team: c.team, id: b.rowId, ...place };
		const n = goal[goalKey(f)] ?? seats.length;
		return {
			n,
			/** What the hub holds, while a press is on its way there. */
			held: seats.length,
			min: Math.min(n, fewestOf(seats)),
			to: async (v: number) => v !== n && need(f, seats.length, v)
		};
	}

	/** The same number, in the panel that fills the job: with none left to fill there, it shuts. */
	async function places(step: NonNullable<ReturnType<typeof stepOf>>, v: number) {
		if (!(await step.to(v))) return;
		await tick();
		if (!fillJob?.g.open.length) done();
	}

	const TEAM_WORDS: Record<string, string> = { av: 'AV Team', band: 'Band', creative: 'Creative' };
	const addGroups = $derived(
		Object.entries(leadData?.add ?? {}).flatMap(([key, jobs]) => {
			if (!jobs.length) return [];
			const cut = key.indexOf('|');
			const row = key.slice(0, cut);
			const team = key.slice(cut + 1);
			const cards = people.services.filter((b) => b.rowId === row).flatMap((b) => b.cards);
			const title =
				cards.find((c) => c.team === team)?.label ??
				TEAM_WORDS[team] ??
				teamNameIn(currentTeamNames(), team) ??
				'Your team';
			return [{ key, title, jobs }];
		})
	);
	$effect(() => {
		canAdd = addGroups.length > 0;
	});
	/** The page's Actions menu: jobs this date does not have yet. */
	/** The first job on the day with a place this leader can fill, from the top. */
	const nextOpen = $derived.by(() => {
		for (const b of leadData ? people.services : [])
			for (const c of b.cards)
				for (const g of groupsOf(c)) if (seatsOf(b, g.open).some((s) => s.pick)) return { b, c, g };
		return null;
	});
	$effect(() => {
		canFill = !!nextOpen;
	});
	export function fillNext() {
		if (nextOpen) fill(nextOpen.b, nextOpen.c, nextOpen.g);
	}
	export function addJob() {
		show({ title: 'Add a job', subtitle: dayTitle(date), body: addBody });
	}
	async function add(key: string, j: AddJobOption) {
		const cut = key.indexOf('|');
		const f = { id: key.slice(0, cut), team: key.slice(cut + 1), part: j.part, job: j.job };
		if (await need(f, 0, 1)) done();
	}

	let reminding = $state.raw<{ rowId: string; team: string } | null>(null);
	/** Who else of a team has not answered, for the whole day: one answer covers it, so the list is the
	 *  same whichever of the day's services it was opened from. */
	function waitingOn(rowId: string, team: string): RemindRow[] {
		const card = past ? null : leadData?.cards[`${rowId}|${team}`];
		if (!card) return [];
		const blocks = people.services.filter((b) => b.rowId === rowId);
		const by: Record<string, RemindRow> = {};
		for (const b of blocks)
			for (const s of b.cards.find((c) => c.team === team)?.seats ?? []) {
				const name = s.mark === 'wait' && !s.you ? seatOf(b, s)?.person : '';
				if (!name) continue;
				by[name] ??= { name, label: s.name, jobs: [], at: card.reminded[name] ?? '' };
				by[name].jobs.push(blocks.length > 1 ? `${s.job}, ${b.title}` : s.job);
			}
		return Object.values(by);
	}
	const waiting = $derived(reminding ? waitingOn(reminding.rowId, reminding.team) : []);
	function openWaiting(b: ServiceBlock, c: TeamCard) {
		reminding = { rowId: b.rowId, team: c.team };
		show({
			title: 'Not answered yet',
			subtitle: `${c.label}, ${dayTitle(date)}`,
			body: waitingBody
		});
	}
	async function message(b: ServiceBlock, c: TeamCard) {
		const names = cardOf(b, c)?.names ?? [];
		const r = await postLead('message', {
			team: c.team,
			words: messageWords({ team: c.label, day: dayTitle(date), names })
		});
		if (!r.ok) toast.show({ message: r.message, tone: 'error' });
	}

	/** The team menu, as the Menu's list and, the same items, the right-click menu. */
	function teamItems(b: ServiceBlock, c: TeamCard) {
		const card = cardOf(b, c);
		if (!card) return [];
		const left = waitingOn(b.rowId, c.team).length;
		return [
			{
				label: nudgeWords(left),
				meta: card.nudgedAt ? `Reminded ${card.nudgedAt}` : undefined,
				show: left > 0,
				onselect: () => openWaiting(b, c)
			},
			{ label: `Message ${c.label}`, show: !!card.room, onselect: () => message(b, c) },
			{
				label: suggestWords(openCount(c)),
				show: card.suggestions > 0 && openCount(c) > 0,
				onselect: () => suggest(b, c, card.team)
			},
			{ label: `Open the ${c.label} schedule`, show: true, href: SETUP[card.team] }
		].filter((i) => i.show);
	}
	function teamSpec(b: ServiceBlock, c: TeamCard): CtxSpec | null {
		const items = teamItems(b, c);
		return items.length
			? {
					label: c.label,
					groups: [items.map(({ label, onselect, href }) => ({ label, onselect, href }))]
				}
			: null;
	}

	// ---------- the row of cards below 1024px ----------
	let rows = $state<Record<string, HTMLElement | undefined>>({});
	let at = $state<Record<string, number>>({});
	const cardsIn = (id: string) => [...(rows[id]?.children ?? [])] as HTMLElement[];
	function scrolled(id: string) {
		const box = rows[id];
		if (!box) return;
		const left = box.getBoundingClientRect().left;
		const gaps = cardsIn(id).map((x) => Math.abs(x.getBoundingClientRect().left - left));
		const end = box.scrollLeft > 0 && box.scrollLeft + box.clientWidth >= box.scrollWidth - 2;
		at[id] = end ? gaps.length - 1 : gaps.indexOf(Math.min(...gaps));
	}
	function slide(id: string, by: number) {
		const box = rows[id];
		const card = cardsIn(id)[(at[id] ?? 0) + by];
		if (!box || !card) return;
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		box.scrollBy({
			left: card.getBoundingClientRect().left - box.getBoundingClientRect().left,
			behavior: still ? 'auto' : 'smooth'
		});
	}
</script>

{#snippet pickBody()}
	<LatePart late={panels}>
		{#snippet children(m)}
			{@const step = fillJob && stepOf(fillJob.b, fillJob.c, fillJob.g)}
			{#if fillJob && step}
				<div class="places">
					<span>Places on this day</span>
					<CountStepper
						label="{fillJob.g.job} places, {where(fillJob.b)}"
						bind:value={() => step.n, (v) => places(step, v)}
						min={step.min}
						max={NEED_MAX}
					/>
				</div>
			{/if}
			{#if pickSeats.length}
				<m.PickPeople seats={pickSeats} all={leadData?.seats} ondone={done} />
			{:else if step}
				<p class="none">Every place is filled.</p>
			{/if}
		{/snippet}
	</LatePart>
{/snippet}
{#snippet personBody()}
	<LatePart late={panels}>
		{#snippet children(m)}
			{#if person && personSeat}
				{@const p = person}
				<m.PersonPanel
					seat={personSeat}
					name={first(personSeat.saidNo) || p.s.name}
					mark={p.s.mark}
					cant={!!personSeat.saidNo}
					reminded={past ? null : (cardOf(p.b, p.c)?.reminded[personSeat.person] ?? '')}
					{also}
					profile={profiles && !personSeat.band && personSeat.person
						? `/my/team/people?who=${encodeURIComponent(personSeat.person)}`
						: ''}
					onchange={() => personSeat && swap(p.b, p.s.job, personSeat, p.s.name)}
					ondone={done}
				/>
			{/if}
		{/snippet}
	</LatePart>
{/snippet}
{#snippet waitingBody()}
	<LatePart late={panels}>
		{#snippet children(m)}
			{#if reminding}
				<m.RemindPanel rows={waiting} at={reminding} ondone={done} />
			{/if}
		{/snippet}
	</LatePart>
{/snippet}
{#snippet suggestBody()}
	<LatePart late={panels}>
		{#snippet children(m)}
			{#if sug}<m.LeadSuggest team={sug.team} rows={sugRows} onput={put} />{/if}
		{/snippet}
	</LatePart>
{/snippet}
{#snippet addBody()}
	<LatePart late={panels}>
		{#snippet children(m)}<m.AddJob
				groups={addGroups}
				busy={Object.keys(goal).length > 0}
				onadd={add}
			/>{/snippet}
	</LatePart>
{/snippet}
{#snippet takeBody()}
	{#if offered}<TakePlace {...offered} ondone={done} />{/if}
{/snippet}
{#snippet waitingChip(c: TeamCard)}
	<StatusChip state="state-not-yet" label="{c.filled - c.yes} waiting" variant="text" />
{/snippet}
{#snippet words(s: PersonSeat, check: readonly string[] = [])}
	<span class="who">
		{s.name}{#if s.you}{' '}(you){/if}
		{#if check.length}
			<!-- For this team's leader only (lead.ts): away, asked not to, not trained. -->
			<span class="check" in:expand>
				<StatusChip state="state-check" label={check.join('. ')} variant="text" />
			</span>
		{/if}
	</span>
	<StatusChip
		state={s.mark === 'yes' ? 'state-confirmed' : 'state-not-yet'}
		label={s.mark === 'yes' ? 'Said yes' : 'Not answered yet'}
		variant="text"
		short="always"
	/>
{/snippet}

<div class="people">
	{#if banner}
		<div class="banner" role="status">
			<span>{banner.message}</span>
			<Button variant="secondary" size="sm" onclick={undo}>Undo</Button>
		</div>
	{/if}
	<StatusKey
		always
		items={[
			{ state: 'state-confirmed', label: 'Said yes' },
			{ state: 'state-not-yet', label: 'Not answered yet' }
		]}
	/>
	{#each people.services as b (b.id)}
		<section class="svc" aria-labelledby="svc-{b.id}">
			<header class="svc-head">
				<h2 id="svc-{b.id}">{where(b)}</h2>
				{#if b.room}<span class="room">{b.room}</span>{/if}
				<span class="count">{placesWords(b.filled, b.total)}</span>
			</header>
			{#if b.folded && !unfolded[b.id]}
				<button
					type="button"
					class="fold-line"
					aria-expanded="false"
					onclick={() => (unfolded[b.id] = true)}
				>
					<span class="fold-words">{foldedWords(b)}</span>
					<span class="fold-yes">Everyone said yes</span>
					<span class="chev"><Icon name="chevron" size={16} /></span>
				</button>
			{:else}
				{#if b.cards.length > 1}
					<div class="slide" role="group" aria-label="Teams, {b.title}">
						<span class="slide-n">
							{b.cards[at[b.id] ?? 0]?.label}, {(at[b.id] ?? 0) + 1} of {b.cards.length}
						</span>
						<span class="flip">
							<IconButton
								icon="chevron"
								label="Earlier team, {b.title}"
								aria-disabled={(at[b.id] ?? 0) === 0}
								onclick={() => slide(b.id, -1)}
							/>
						</span>
						<IconButton
							icon="chevron"
							label="Next team, {b.title}"
							aria-disabled={(at[b.id] ?? 0) >= b.cards.length - 1}
							onclick={() => slide(b.id, 1)}
						/>
					</div>
				{/if}
				<div class="cards" bind:this={rows[b.id]} onscroll={() => scrolled(b.id)} in:expand>
					{#each b.cards as c (c.team)}
						{@const items = teamItems(b, c)}
						{@const cant = cantOf(b, c)}
						{@const open = openCount(c)}
						<article
							class="team"
							aria-labelledby="t-{b.id}-{c.team}"
							use:contextMenu={() => teamSpec(b, c)}
						>
							<header class="team-head">
								<h3 id="t-{b.id}-{c.team}">
									{c.label}
									{#if c.yours}<span class="yours">your team</span>{/if}
								</h3>
								{#if items.length}<Menu icon="more" label={`${c.label} options`} {items} />{/if}
								<p class="tally">
									<StatusChip state="state-confirmed" label="{c.yes} yes" variant="text" />
									{#if c.filled > c.yes}
										{#if waitingOn(b.rowId, c.team).length}
											<button
												type="button"
												class="pill wait tap-hit"
												aria-haspopup="dialog"
												onclick={() => openWaiting(b, c)}
											>
												{@render waitingChip(c)}<span class="visually-hidden">
													: {c.label}, {where(b)}
												</span>
											</button>
										{:else}
											{@render waitingChip(c)}
										{/if}
									{/if}
									{#if cant}
										<StatusChip state="state-cant" label="{cant} can't" variant="text" />
									{/if}
									{#if open && !past}
										<button
											type="button"
											class="pill tap-hit"
											aria-haspopup="dialog"
											onclick={(e) => needed(e, b, c)}
										>
											{neededWords(open)}<span class="visually-hidden">
												: {c.label}, {where(b)}
											</span>
										</button>
									{/if}
								</p>
							</header>
							<ul class="jobs">
								{#each groupsOf(c) as g (g.job)}
									{@const step = stepOf(b, c, g)}
									{@const openLead = seatsOf(b, g.open)}
									{@const short = g.open.filter((s) => !s.optional).length}
									{@const offer = notMine(c) ? offerOf(b, g.open) : undefined}
									<li class="job" style:--tone={g.tone ? `var(--${g.tone})` : undefined}>
										<div class="job-head" class:tooled={!!step}>
											<span class="job-name">{g.job}</span>
											<span class="mid">
												{#if past && short}
													<span class="pill maybe">Nobody</span>
												{:else if short}
													<!-- Off the Tab path where the button beside it does the same. -->
													<button
														type="button"
														class="pill tap-hit"
														aria-haspopup="dialog"
														tabindex={openLead.length || offer ? -1 : undefined}
														onclick={(e) => needed(e, b, c, g)}
													>
														{neededWords(short)}<span class="visually-hidden">
															: {g.job}, {where(b)}
														</span>
													</button>
												{:else if g.open.length && !past}
													<span class="pill maybe">Optional</span>
												{/if}
												{#if step}
													<span class="tools">
														<CountStepper
															label="{g.job} needed, {where(b)}"
															bind:value={() => step.n, (v) => step.to(v)}
															min={step.min}
															max={NEED_MAX}
														/>
													</span>
												{/if}
											</span>
											{#if openLead.length}
												<span class="fill">
													<Button variant="secondary" size="sm" onclick={() => fill(b, c, g)}>
														Fill<span class="visually-hidden">{` ${g.job}, ${where(b)}`}</span>
													</Button>
												</span>
											{:else if offer}
												<span class="fill">
													<Button
														variant="secondary"
														size="sm"
														busy={taking === `${offer.serviceId}|${offer.slot}`}
														onclick={() => take(offer)}
													>
														I'll do it<span class="visually-hidden">: {g.job}, {where(b)}</span>
													</Button>
												</span>
											{/if}
										</div>
										<ul>
											{#each g.on as s (s.key)}
												{@const check = past ? [] : seatOf(b, s)?.check}
												{@const act =
													s.you && onpart
														? onpart
														: seatOf(b, s)
															? () => openPerson(b, c, s)
															: null}
												<li class:you={s.you}>
													{#if act}
														<button type="button" class="row" aria-haspopup="dialog" onclick={act}>
															{@render words(s, check)}
														</button>
													{:else if notMine(c)}
														<button
															type="button"
															class="row"
															aria-haspopup="dialog"
															onclick={(e) =>
																whoCan(e.currentTarget, b, c, `${s.name} on ${s.job}`)}
														>
															{@render words(s)}
														</button>
													{:else}
														<span class="row">{@render words(s)}</span>
													{/if}
												</li>
											{/each}
											{#each openLead.filter((s) => s.saidNo) as s (s.key)}
												{@const at = g.open.find((x) => seatOf(b, x)?.key === s.key)}
												<li>
													<button
														type="button"
														class="row no"
														aria-haspopup="dialog"
														onclick={() => at && openPerson(b, c, at)}
													>
														<span class="who">{s.saidNo}</span>
														<StatusChip state="state-cant" label="Can't" variant="text" />
													</button>
												</li>
											{/each}
										</ul>
									</li>
								{/each}
							</ul>
						</article>
					{/each}
				</div>
			{/if}
		</section>
	{:else}
		{#if !people.events.length}<p class="none">Nobody is on this date yet.</p>{/if}
	{/each}

	{#each people.events as e (e.id)}
		<section class="svc" aria-labelledby="ev-{e.id}">
			<header class="svc-head">
				<h2 id="ev-{e.id}">{e.title}, {e.time}</h2>
				{#if e.place}<span class="room">{e.place}</span>{/if}
			</header>
			<ul class="crew">
				{#each e.crew as r, n (n)}
					<li>
						<span class="crew-job">{r.job}</span>
						<span class="who">{r.names.join(', ')}</span>
						{#if r.open && !past}
							{#if can(page.data.myRoles ?? [], 'events.read')}
								<!-- The event's own sheet has "I'll do it", and its leader's tools. -->
								<a class="pill tap-hit" href="/my/events?open={encodeURIComponent(e.id)}">
									{neededWords(r.open)}<span class="visually-hidden">: {r.job}, {e.title}</span>
								</a>
							{:else}
								<span class="pill">{neededWords(r.open)}</span>
							{/if}
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/each}

	{#if ownCard && !past}
		<WhoCan can="on" team={ledBy(ownCard.team)} about={dayTitle(date)} />
	{/if}

	{#if people.standby || people.learning || people.away}
		<ul class="notes">
			{#if people.standby}<li>Standby: {people.standby}</li>{/if}
			{#if people.learning}<li>Learning: {people.learning}</li>{/if}
			{#if people.away && people.away.count}
				<li>Away: {withReasons(people.away.names, people.awayWhy)}</li>
			{/if}
		</ul>
	{/if}
</div>

<style>
	.people {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-5);
		min-width: 0;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.none {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-base);
	}
	.svc {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-3);
		min-width: 0;
	}
	.svc-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-4);
		padding-bottom: var(--s-2);
		border-bottom: 1px solid var(--ln);
	}
	.svc-head h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	.room,
	.count {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.count {
		margin-inline-start: auto;
	}
	.slide {
		display: flex;
		align-items: center;
		gap: var(--s-1);
	}
	.slide-n {
		flex: 1;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.slide :global([aria-disabled='true']) {
		opacity: 0.5;
	}
	.flip {
		display: inline-grid;
		transform: scaleX(-1);
	}
	.cards {
		display: grid;
		gap: var(--s-4);
	}
	.team {
		min-width: 0;
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.team-head {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-rows: minmax(var(--icon-btn), auto) minmax(var(--btn-h-sm), auto);
		align-items: center;
		gap: 0 var(--s-2);
		padding: var(--s-2) var(--s-3);
	}
	.team-head h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
	}
	.yours {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
	}
	.tally {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin: 0;
	}
	.pill {
		padding: var(--s-h) var(--s-2h);
		border-radius: var(--r-pill);
		background: var(--warnbg);
		color: var(--warn);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		white-space: nowrap;
	}
	.pill.maybe {
		background: var(--sf2);
		color: var(--ink2);
	}
	/* The same dashed gap as in Many weeks: it is there to be pressed. */
	button.pill,
	a.pill {
		border: 1px dashed currentColor;
		background: none;
		font-family: inherit;
		line-height: inherit;
		text-decoration: none;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			opacity var(--dur-1);
	}
	button.pill:hover,
	a.pill:hover {
		background: var(--warnbg);
	}
	button.pill:focus-visible,
	a.pill:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	/* Somebody is there: a whole line round it, where a gap has a dashed one. */
	button.wait {
		border: 1px solid var(--ln2);
		color: var(--ink2);
	}
	button.wait:hover {
		background: var(--sf2);
	}
	.job {
		padding: var(--s-1) var(--s-3);
		border-top: 1px solid var(--ln);
		box-shadow: inset 3px 0 0 var(--tone, transparent);
	}
	.job-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--s-2);
		min-height: var(--btn-h);
	}
	.job-name {
		flex: 1 1 5rem;
		min-width: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: break-word;
	}
	.mid {
		display: inline-grid;
		align-items: center;
		justify-items: end;
	}
	.mid > * {
		grid-area: 1 / 1;
		transition: opacity var(--dur-1);
	}
	/* With a mouse the minus and plus show when a full job is pointed at or focused. A job with a place
	   to fill has them in the panel its "1 needed" opens: nothing may change under the pointer. */
	@media (hover: hover) and (pointer: fine) {
		.job:not(:hover, :focus-within) .tools {
			opacity: 0;
		}
		.pill + .tools {
			display: none;
		}
	}
	.places {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--btn-h);
		margin-bottom: var(--s-3);
		padding-bottom: var(--s-2);
		border-bottom: 1px solid var(--ln);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* By touch both are always there: the minus and plus by the job, what is missing under it. */
	@media not ((hover: hover) and (pointer: fine)) {
		.tooled {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.tooled .mid {
			display: contents;
		}
		.tooled .tools {
			grid-area: 1 / 2;
		}
		.tooled .pill {
			grid-area: 2 / 1;
			justify-self: start;
		}
		.tooled .fill {
			grid-area: 2 / 2;
			justify-self: end;
		}
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--btn-h);
		padding: 0;
		border: 0;
		border-radius: var(--r-xs);
		background: none;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		text-align: start;
	}
	button.row {
		cursor: pointer;
	}
	button.row:hover .who {
		text-decoration: underline;
	}
	button.row:focus-visible,
	.fold-line:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	@media (pointer: coarse) {
		button.row {
			min-height: var(--tap);
		}
	}
	.who {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.you .who {
		font-weight: var(--w-bold);
	}
	.check {
		display: block;
	}
	.row:has(.check) {
		padding-block: var(--s-1);
	}
	.no .who {
		color: var(--ink2);
	}
	.banner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--accbg);
		font-size: var(--t-sm);
	}
	.fold-line {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--row-table);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.fold-words {
		flex: 1;
		min-width: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.fold-yes {
		color: var(--ok);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.chev {
		display: inline-grid;
		color: var(--ink3);
	}
	.crew {
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.crew li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-table);
		padding: var(--s-1) var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.crew li:first-child {
		border-top: 0;
	}
	.crew-job {
		flex: 1 1 6rem;
		min-width: 0;
		overflow-wrap: break-word;
	}
	.notes {
		display: grid;
		gap: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
	}

	/* Phones and tablets: one row of cards to swipe, each stopping at the edge. */
	@media (max-width: 1023.98px) {
		.cards {
			/* Holds the chips' screen reader words (absolute), or they widen the whole page. */
			position: relative;
			grid-auto-flow: column;
			grid-auto-columns: min(88%, 22rem);
			align-items: start;
			gap: var(--s-3);
			overflow-x: auto;
			overscroll-behavior-x: contain;
			scroll-snap-type: x mandatory;
			scrollbar-width: none;
		}
		.cards:not(:has(> :nth-child(2))) {
			grid-auto-columns: 100%;
		}
		.team {
			scroll-snap-align: start;
		}
	}
	@media (min-width: 1024px) {
		.slide {
			display: none;
		}
		.cards {
			grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
			align-items: start;
		}
	}
</style>
