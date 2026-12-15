<script lang="ts">
	// The order as a cue grid (docs/DESIGN.md "Cue grid and station tiles"): a run list on the
	// left, tiles in the middle (one per item, a coloured label bar saying what kind it is) and an
	// inspector on the right with every job's cue for the item you picked. A List view keeps the
	// old run sheet as the alternative, and a Document view shows this Sunday's worship documents
	// as the planner wrote them (PlannerDocs): it is there whenever a file came in, and it is the
	// view the page opens on when no run of service could be read from the order, so the usual
	// order never stands in for a document the reader has not seen. This week's items when the planner's order of worship was
	// read, otherwise the usual order (it says so). Selection is the reader's own, except while a
	// coordinator is calling the service (Live Sunday): then the order is the run's, the item on
	// now and the next are marked, and the screen follows until the reader looks elsewhere.
	// Counts (no names) go to /admin/report.
	import { serviceName } from '#lib/catalog.js';
	import { onMount, tick, untrack } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { edgeFade } from '#lib/edge-fade.js';
	import { fitFrame } from '#lib/fit-frame.js';
	import { serviceFromParam } from '#lib/service-page.js';
	import LiveNow from '#lib/components/live/LiveNow.svelte';
	import BoothReady from '#lib/components/live/BoothReady.svelte';
	import LiveDock from '#lib/components/live/LiveDock.svelte';
	import LiveStart from '#lib/components/live/LiveStart.svelte';
	import LiveReport from '#lib/components/live/LiveReport.svelte';
	import { LiveRunClient, liveSocket } from '#lib/live-run-client.svelte.js';
	import { emptyLiveState, nextIndex, type LiveState } from '#lib/live-run.js';
	import type { LiveStart as Start } from '#lib/server/live-page.js';
	import {
		Avatar,
		Button,
		Card,
		CueTile,
		EmptyState,
		JobCell,
		PersonPeek,
		Segmented,
		Sheet,
		SlimHeader
	} from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import PlannerDocs from './PlannerDocs.svelte';
	import DocTable from './DocTable.svelte';
	import ItemWords from './ItemWords.svelte';
	import { editLinkFor } from '#lib/content-registry.js';
	import { can } from '#lib/capabilities.js';
	import { firstJob, firstService, kindLabel, numbered } from '#lib/content/order.js';
	import {
		JOB_ICON,
		JOB_NAMES,
		KIND_ICON,
		itemIcon,
		columnsFromTops,
		indexFromHash,
		inspectorJobs,
		pickColumns,
		fitGrid,
		keyToStep,
		sectionChips,
		sectionIcon,
		sectionOf,
		stepIndex,
		type StepKey
	} from '#lib/cue-grid.js';
	import type { UsageKey } from '#lib/order-use.js';
	import { glideMark, prefersReducedMotion, rise } from '#lib/motion.js';
	import { longDate } from '#lib/team.js';
	import { receivedLabel } from '#lib/worship.js';
	import { sem } from '#lib/semantics.js';
	import type { JobTone, ServiceName } from '#lib/team.js';
	import type { OrderPageData } from '#lib/server/team-order.js';

	// The order for the service page's Order tab (the team and the worship team: the
	// same grid with first names and no "your job"). `countUrl` is where the use counts go; the
	// worship page passes none, so it counts nothing.
	let {
		data,
		back,
		countUrl,
		worship = false,
		live,
		starts = [],
		bare = false
	}: {
		data: OrderPageData;
		back: { href: string; label: string };
		countUrl?: string;
		worship?: boolean;
		/** The live run as the page loaded it, and today's services a caller can start. */
		live?: LiveState;
		starts?: Start[];
		/** Drawn inside the service page's Order tab: no page header, back link or live run. */
		bare?: boolean;
	} = $props();

	// svelte-ignore state_referenced_locally
	const lr = new LiveRunClient(live ?? emptyLiveState(), liveSocket(), () =>
		invalidate('live:data')
	);
	$effect(() => {
		const next = live;
		if (next) untrack(() => lr.apply(next));
	});
	// A guardian viewing as their child may not read the live run, so never ask for it.
	onMount(() => (page.data.acting || bare ? undefined : lr.start()));
	/** The run being called, or null. */
	const run = $derived(lr.state.run?.state === 'live' ? lr.state.run : null);
	/** A follower looking at another item stops following until "Back to now". */
	let follow = $state(true);
	/** The caller's tapped tile: the next Standby goes there. */
	let picked = $state<number | null>(null);

	const SERVICES: ServiceName[] = ['Traditional', 'Contemporary'];

	// A link can name the service (`?service=Traditional`); otherwise it opens on the person's own.
	// svelte-ignore state_referenced_locally
	const startService =
		serviceFromParam(page.url.searchParams.get('service')) ?? firstService(data.served);
	// svelte-ignore state_referenced_locally
	let service = $state<ServiceName>(startService);
	// svelte-ignore state_referenced_locally
	let job = $state<JobTone>(firstJob(data.usual[startService], data.mine));
	type View = 'grid' | 'list' | 'doc';
	/** The view a service opens on: its document when no run of service was read from it. */
	const openOn = (s: ServiceName): View =>
		!data.week[s] && data.docs[s].length && live?.run?.state !== 'live' ? 'doc' : 'grid';
	// svelte-ignore state_referenced_locally
	let view = $state<View>(openOn(startService));
	// The desktop grid is its own console (the strip is its last row); every other live view is a
	// frame that ends above the strip, so the strip never covers a tile.
	let wide = $state(false);
	onMount(() => {
		const mq = matchMedia('(min-width: 1024px)');
		const set = () => (wide = mq.matches);
		set();
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});
	// A phone keeps ONE row of chips above the first item (the sections): the service, the view
	// and "show cues for" sit behind one "Options" button and a Sheet. From 640px they stay inline.
	let phone = $state(false);
	let optionsOpen = $state(false);
	onMount(() => {
		const mq = matchMedia('(max-width: 639px)');
		const set = () => {
			phone = mq.matches;
			if (!phone) optionsOpen = false;
		};
		set();
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});
	const framed = $derived(!!run && !(wide && view === 'grid'));
	let sel = $state(0);
	let expanded = $state(false);
	/** The "Words" fold in the cue panel: once opened it stays open from item to item. */
	let wordsOpen = $state(false);
	let dockH = $state(0);
	let tabsH = $state(56);
	let gridEl = $state<HTMLElement>();
	let railEl = $state<HTMLElement>();
	let gridW = $state(0);
	let gridH = $state(0);

	// This Sunday's order when the planner's order of worship came in and could be read
	// (#lib/worship.ts); otherwise the usual order, which says so.
	const anyWeek = $derived(Object.keys(data.week).length > 0);
	const real = $derived(data.week[service]);
	/** "Read by AI, check it": icon, hue and words from the one semantics map. */
	const AI_READ = sem('read-by-ai');
	/** This Sunday's documents for the service, with their full words. */
	const docs = $derived(data.docs[service]);
	// A service being called is followed on the grid, not in the document.
	$effect(() => {
		if (run && untrack(() => view) === 'doc') view = 'grid';
	});
	// The run keeps the order as it was at Start.
	const onService = $derived(!!run && run.service === service);
	const order = $derived(onService ? run!.order : (real?.order ?? data.usual[service]));
	const items = $derived(numbered(order));
	// Coordinators, editors and the worship leader edit the usual order (not during a run).
	const editHref = $derived(editLinkFor('order', page.data.myRoles ?? []));
	const chips = $derived(sectionChips(items));
	const team = $derived(data.teams[service]);
	const mineHere = $derived(team?.some((m) => m.you && m.tone === job) ?? false);
	const at = $derived(Math.min(sel, Math.max(0, items.length - 1)));
	const cur = $derived(items[at]);
	const curSection = $derived(sectionOf(chips, at));
	const jobsHere = $derived(inspectorJobs(order.jobs, data.mine, worship));
	const nextAt = $derived(onService ? nextIndex(run!.current, run!.standby, items.length) : -1);
	const liveJobs = $derived(lr.state.mine.length ? lr.state.mine : [job]);
	const browsing = $derived(!!run && !run.youAreCaller && (!onService || !follow));
	// Which item is on now, as the key for the gliding marker (DESIGN.md "Live marker glides").
	const nowKey = $derived(onService ? `${run!.id}-${run!.current}` : null);
	const markOf = (i: number) =>
		onService && i === run!.current
			? ('now' as const)
			: i === nextAt
				? ('next' as const)
				: undefined;

	// A run starting (or one already on when the page opens) shows its service and follows it.
	let seenRun = '';
	let seenAt = -1;
	$effect(() => {
		const r = run;
		if (!r) {
			seenRun = '';
			seenAt = -1;
			picked = null;
			return;
		}
		const fresh = r.id !== seenRun;
		const moved = r.current !== seenAt;
		seenRun = r.id;
		seenAt = r.current;
		untrack(() => {
			if (fresh) {
				service = r.service;
				if (lr.state.mine.length) job = lr.state.mine[0];
				follow = true;
				picked = null;
			}
			if (!(fresh || moved) || !follow || service !== r.service) return;
			picked = null;
			sel = r.current;
			void tick().then(() => reveal(r.current));
		});
	});

	/** Bring a tile into view inside the grid (or the page on a phone), without moving focus. */
	function reveal(i: number) {
		// On a phone the page itself scrolls: never push the Now panel off screen for the reader.
		const now = document.querySelector('[aria-label="Live service"]');
		const phone = !matchMedia('(min-width: 1024px)').matches;
		if (phone && now && now.getBoundingClientRect().bottom > 0) return;
		const el =
			view === 'grid'
				? gridEl?.querySelector<HTMLElement>(`[data-i="${i}"]`)
				: document.getElementById(`item-${i + 1}`);
		el?.scrollIntoView({ block: phone ? 'center' : 'nearest', behavior: smooth() });
	}

	function backToNow() {
		if (!run) return;
		service = run.service;
		follow = true;
		sel = run.current;
		void tick().then(() => reveal(run.current));
	}
	const jobOptions = $derived(
		order.jobs.map((j) => ({
			value: j,
			label: JOB_NAMES[j]
		}))
	);
	/** Who is on each job this Sunday, for the avatars beside its name in "Show cues for". */
	function peopleFor(j: JobTone) {
		return (team ?? [])
			.filter((m) => m.tone === j)
			.map((m) => ({ name: m.name, needed: m.needed, you: m.you && !worship }));
	}
	// The directory is the team's (team.directory); the worship page never links into it.
	const directory = $derived(!worship && can(page.data.myRoles, 'team.directory'));
	/** Columns for the tiles: balanced so the last row is not an orphan (see pickColumns). */
	const fit = $derived.by(() => {
		if (gridW <= 0) return { cols: 0, compact: false };
		const o = { minTile: 150, niceTile: 160 };
		// The desktop console has a fixed height: rows go compact before the grid scrolls. Below
		// 1024px the page scrolls and the tiles keep their usual height.
		return wide
			? fitGrid(items.length, gridW - 10, gridH - 10, o)
			: { cols: pickColumns(items.length, gridW - 10, gridH - 10, o), compact: false };
	});
	const cols = $derived(fit.cols);
	// The last row never stops short: the tiles left over share the full width. The grid is
	// drawn on cols x left tracks, a usual tile takes `left` of them and a last-row tile `cols`.
	const left = $derived(cols > 1 && items.length > cols ? items.length % cols : 0);
	// A special service on its own day has its own order or none: never the usual Sunday's.
	const borrowed = $derived(!!data.special && !real && !run);
	const none = $derived(borrowed && !data.docs[service].length);
	const title = $derived(
		data.special ? data.special : anyWeek ? "This Sunday's order" : 'The usual order'
	);
	const lede = $derived(
		data.special
			? 'A special service has its own order. It shows here when its order of worship comes in.'
			: anyWeek
				? worship
					? "This week's running order from the order of worship. On the day, the person leading wins."
					: "This week's running order from the order of worship, with what your job does at each point. On the day, the person leading wins."
				: worship
					? "How each service usually runs. It is the usual order, not this week's: on the day, the bulletin and the person leading win."
					: "How each service usually runs, and what your job does at each point. It is the usual order, not this week's: on the day, the bulletin and the person leading win."
	);
	const status = $derived(
		none
			? undefined
			: real
				? real.from === 'hub'
					? `Planned by the leaders, shown ${receivedLabel(real.receivedAt)}`
					: real.from === 'planning-center'
						? `From this week's Planning Center plan, changed ${receivedLabel(real.receivedAt)}`
						: `From this week's order of worship, received ${receivedLabel(real.receivedAt)}`
				: page.data.settings.checked.order
					? undefined
					: 'Still being checked by the leaders'
	);

	function peopleOn(j: JobTone): string {
		const names = (team ?? [])
			.filter((m) => m.tone === j)
			.map((m) => (m.needed ? 'Open' : m.you && !worship ? 'You' : m.name));
		return names.join(', ');
	}

	function count(key: UsageKey) {
		if (!countUrl) return;
		try {
			void fetch(countUrl, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ key }),
				keepalive: true
			}).catch(() => {});
		} catch {
			// counting must never get in the way of reading
		}
	}

	const smooth = () => (prefersReducedMotion() ? 'auto' : 'smooth');

	/**
	 * When something follows the console (the blocking chart), the console still takes the first
	 * window: this tells the CSS how much of the page sits above it (`--oc-above`).
	 */
	function measureAbove(el: HTMLElement) {
		const wrap = el.closest<HTMLElement>('.oc');
		if (!wrap || typeof ResizeObserver === 'undefined') return;
		const set = () => {
			const above = el.getBoundingClientRect().top - wrap.getBoundingClientRect().top;
			wrap.style.setProperty('--oc-above', `${Math.round(above)}px`);
		};
		const ro = new ResizeObserver(set);
		ro.observe(wrap);
		set();
		return { destroy: () => ro.disconnect() };
	}

	function measureTabs() {
		const t = document.querySelector<HTMLElement>('.tabs');
		tabsH = t && getComputedStyle(t).display !== 'none' ? t.offsetHeight : 0;
	}

	function fromHash() {
		const i = indexFromHash(location.hash, items.length);
		if (i !== null) {
			sel = i;
			if (view === 'list') {
				document.getElementById(`item-${i + 1}`)?.scrollIntoView({ block: 'center' });
			}
		}
	}

	onMount(() => {
		count('order.view');
		try {
			if (view === 'grid' && localStorage.getItem('cv-order-view') === 'list') view = 'list';
		} catch {
			// private window: the grid is the default
		}
		fromHash();
		measureTabs();
		addEventListener('resize', measureTabs);
		addEventListener('hashchange', fromHash);
		return () => {
			removeEventListener('resize', measureTabs);
			removeEventListener('hashchange', fromHash);
		};
	});

	/** Select an item (0-based): the ring moves, the inspector follows, the address keeps it. */
	async function select(i: number, opts: { focus?: boolean; scroll?: boolean } = {}) {
		sel = i;
		if (run && run.service === service) {
			if (run.youAreCaller) picked = i === run.current ? null : i;
			else follow = i === run.current;
		}
		try {
			history.replaceState(history.state, '', `#item-${i + 1}`);
		} catch {
			// the address is a nicety
		}
		await tick();
		if (opts.focus || opts.scroll) {
			const el = gridEl?.querySelector<HTMLElement>(`[data-i="${i}"]`);
			if (opts.scroll) el?.scrollIntoView({ block: 'nearest', behavior: smooth() });
			if (opts.focus) el?.focus({ preventScroll: true });
		}
		// Keep the picked row in view in the run list too, when it is showing.
		if (railEl?.offsetParent) {
			railEl
				.querySelector<HTMLElement>('.rl-row.on')
				?.scrollIntoView({ block: 'nearest', behavior: smooth() });
		}
	}

	function columns() {
		const tiles = [...(gridEl?.querySelectorAll<HTMLElement>('[data-i]') ?? [])];
		return columnsFromTops(tiles.map((t) => t.offsetTop));
	}

	function stepTo(key: StepKey) {
		void select(stepIndex(at, items.length, key, columns()), { scroll: true });
	}

	function onTileKey(e: KeyboardEvent, i: number) {
		const key = keyToStep(e.key);
		if (!key) return;
		e.preventDefault();
		void select(stepIndex(i, items.length, key, columns()), { focus: true, scroll: true });
	}

	function pickChip(first: number) {
		void select(first, { scroll: true });
		count('order.jump');
	}

	function pickRail(i: number) {
		void select(i, { scroll: true });
		count('order.jump');
	}

	function pickService(v: string) {
		const s = v as ServiceName;
		if (s === service) return;
		service = s;
		job = firstJob(data.usual[s], data.mine);
		sel = 0;
		expanded = false;
		if (openOn(s) === 'doc') view = 'doc';
		else if (view === 'doc' && !data.docs[s].length) view = 'grid';
		count('order.service');
	}

	function pickView(v: string) {
		view = v === 'list' ? 'list' : v === 'doc' ? 'doc' : 'grid';
		// The document is opened on purpose each time; only Grid or List is remembered.
		if (view !== 'doc') {
			try {
				localStorage.setItem('cv-order-view', view);
			} catch {
				// not remembered, still works
			}
		}
		if (view === 'list') {
			void tick().then(() =>
				document.getElementById(`item-${at + 1}`)?.scrollIntoView({ block: 'center' })
			);
		}
	}

	/** List view: the run sheet's jump, kept as it was. */
	function jump(e: MouseEvent, n: number) {
		const el = document.getElementById(`item-${n}`);
		if (!el) return;
		e.preventDefault();
		history.replaceState(history.state, '', `#item-${n}`);
		el.scrollIntoView({ behavior: smooth(), block: 'center' });
		el.focus({ preventScroll: true });
		el.classList.remove('landed');
		void el.offsetWidth;
		el.classList.add('landed');
		count('order.jump');
	}
</script>

<svelte:head>
	<title>{run ? `Live: ${serviceName(run.service)}` : title} · Crestview Media &amp; Worship</title>
</svelte:head>

{#snippet cueRows(compact: boolean)}
	<!-- Booth cues are for the booth: the worship view leaves them out (flow audit 8, Worship 7). -->
	{#if cur && !worship}
		<!-- Jobs with a cue (and your own job, always) get a row; the rest share one quiet line. -->
		{@const busy = jobsHere.filter((x) => x.yours || cur.cues[x.job])}
		{@const quiet = jobsHere.filter((x) => !x.yours && !cur.cues[x.job])}
		<ul class="cues" class:compact>
			{#each busy as { job: j, yours } (j)}
				{@const cue = cur.cues[j]}
				<li class="cue" class:yours style:--jc="var(--{j})">
					<span class="jico"><Icon name={JOB_ICON[j]} size={20} stroke={2.2} /></span>
					<span class="jbody">
						<span class="jname">
							{JOB_NAMES[j]}
							{#if yours}<span class="yourjob">Your job</span>{/if}
							{#if peopleOn(j)}<span class="jwho">{peopleOn(j)}</span>{/if}
						</span>
						{#if cue}
							<span class="jcue">{cue}</span>
						{:else}
							<span class="jnone">Nothing new</span>
						{/if}
					</span>
				</li>
			{/each}
		</ul>
		{#if quiet.length}
			<p class="quiet">
				Nothing new for
				{#each quiet as { job: j } (j)}
					<span class="jtag" style:--jc="var(--{j})">
						<Icon name={JOB_ICON[j]} size={14} stroke={2.4} />{JOB_NAMES[j]}
					</span>
				{/each}
			</p>
		{/if}
	{/if}
{/snippet}

{#snippet serviceSwitch()}
	<Segmented
		name="order-service"
		legend="Service"
		value={service}
		options={SERVICES.map((s) => ({ value: s, label: serviceName(s) }))}
		onchange={pickService}
	/>
{/snippet}

{#snippet viewAndJob()}
	<Segmented
		name="order-view"
		tour="order-view"
		legend="View"
		value={view}
		options={[
			...(borrowed
				? []
				: [
						{ value: 'grid', label: 'Grid' },
						{ value: 'list', label: 'List' }
					]),
			...(docs.length ? [{ value: 'doc', label: 'Document' }] : [])
		]}
		onchange={pickView}
	/>
	<div class="cuefield">
		<Segmented
			name="order-cue-job"
			legend="Show cues for"
			value={job}
			options={jobOptions}
			onchange={(v) => {
				job = v as typeof job;
				count('order.job');
			}}
		>
			{#snippet after(v)}
				<PersonPeek
					people={peopleFor(v as JobTone)}
					role={JOB_NAMES[v as JobTone]}
					link={directory}
				/>
			{/snippet}
		</Segmented>
	</div>
{/snippet}

{#snippet pager()}
	<div class="pager">
		<button
			type="button"
			class="pbtn sweep"
			disabled={at === 0}
			onclick={() => stepTo('prev')}
			aria-label="Previous item"
		>
			<span class="flip"><Icon name="arrow-right" size={18} stroke={2.4} /></span>
			<span class="pw">Previous</span>
		</button>
		<span class="of readout" aria-live="polite">{at + 1} of {items.length}</span>
		<button
			type="button"
			class="pbtn sweep"
			disabled={at === items.length - 1}
			onclick={() => stepTo('next')}
			aria-label="Next item"
		>
			<span class="pw">Next</span>
			<Icon name="arrow-right" size={18} stroke={2.4} />
		</button>
	</div>
{/snippet}

{#snippet headBits()}
	<details class="about">
		<summary><Icon name="info" size={18} stroke={2.2} />About this order</summary>
		<p class="pop" in:rise={{ duration: 160, y: 4 }}>{lede}</p>
	</details>
	{#if editHref && !run && !data.special}
		<EditThis href="{editHref}/{service.toLowerCase()}" label="Edit the usual order" />
	{/if}
	{#if phone && !none}
		<span class="optbtn">
			<Button
				variant="quiet"
				icon="list"
				aria-label="Options: {serviceName(service)}"
				onclick={() => (optionsOpen = true)}
			>
				{serviceName(service)}
			</Button>
		</span>
	{/if}
{/snippet}

{#snippet headControls()}
	<!-- Fixed order on a row of its own: picking a service changes the job options, so
	     nothing here may move because a neighbour grew or shrank. Live buttons come
	     and go, so they sit last, pushed to the far end. -->
	<div class="controls" role="group" aria-label="Order options">
		{#if !phone && !none}
			{@render serviceSwitch()}
			{@render viewAndJob()}
		{/if}
		<span class="livebtns">
			<LiveStart {lr} services={starts} />
			<LiveReport {lr} />
		</span>
	</div>
{/snippet}

<div
	class="page-col oc num-mono"
	class:page-wrap={!bare}
	class:bare
	class:gridmode={view === 'grid' && !borrowed}
	class:islive={!!run}
	class:ownjob={!!run && (run.youAreCaller || lr.state.mine.length > 0)}
	style:--oc-dock="{dockH}px"
	style:--tabs-h="{tabsH}px"
>
	<div class="oframe" class:live={framed} use:fitFrame={framed}>
		<div class="oscroll">
			{#if bare}
				<!-- Inside the service page the page's own header is above; the order keeps only its
				     status line, the About disclosure and its choices. -->
				<div class="barehead">
					{#if status}<p class="barestatus">{status}</p>{/if}
					{@render headBits()}
					{@render headControls()}
				</div>
			{:else}
				<SlimHeader {title} {status} {back} stackEnd>
					{@render headBits()}
					{#snippet end()}
						{@render headControls()}
					{/snippet}
				</SlimHeader>
			{/if}

			{#if phone}
				<Sheet bind:open={optionsOpen} title="Order options">
					<div class="optsheet">
						{@render serviceSwitch()}
						{@render viewAndJob()}
					</div>
				</Sheet>
			{/if}

			{#if none}
				<Card label="No order for this service">
					<EmptyState title="No order for this service" icon="calendar">
						{data.special} has no order of worship in the hub yet. The usual Sunday's order is not it,
						so it is not shown here.
						{#snippet action()}
							{#if can(page.data.myRoles, 'worship.manage')}
								<Button href="/admin/worship">Add its order</Button>
							{/if}
							{#if data.regular}
								<Button variant="secondary" href={`/my/schedule/${data.regular}?tab=order`}>
									See Sunday's usual order
								</Button>
							{/if}
						{/snippet}
					</EmptyState>
				</Card>
			{:else}
				{#if run}
					<LiveNow {lr} jobs={liveJobs} />
				{/if}
				{#if lr.state.booth}<BoothReady lamps={lr.state.booth} />{/if}

				{#if run}
					<!-- While live the panel above says what is on; the notes about the file are not needed. -->
				{:else if view === 'doc'}
					<div class="note withact">
						<p>
							{#if real?.from === 'planning-center'}
								This week's documents as they were written. Grid and List show this week's Planning
								Center plan, which comes first when both are there.
							{:else if real}
								This week's documents as they were written. The run of service read from the order
								is in Grid and List.
							{:else if borrowed}
								This service's documents as they were written.
							{:else}
								This week's documents as they were written. The items could not be picked out of the
								order, so Grid and List show the usual order with every job's cues.
							{/if}
						</p>
						{#if !borrowed}
							<Button variant="secondary" onclick={() => pickView('grid')}>
								{real ? 'Show the run of service' : 'Show the usual order'}
							</Button>
						{/if}
					</div>
				{:else if !real && docs.length}
					<div class="note withact">
						<p>
							This is the usual order. The items could not be picked out of this week's {serviceName(
								service
							)} document, so read it for what is different this Sunday.
						</p>
						<Button variant="secondary" onclick={() => pickView('doc')}>
							Read this week's document
						</Button>
					</div>
				{:else if real}
					<div class="note withact">
						<p>
							{#if real.byAi}
								<span class="aimark" data-hue={AI_READ.hue}>
									<Icon name={AI_READ.icon} size={14} stroke={2.4} />{AI_READ.label}
								</span>
								The usual reader could not pick the items out of this week's document, so a computer did.
								Every item is written in the document, but one may be missing or misplaced: check them
								against the full document.
							{/if}
							{#if real.from === 'hub'}
								The leaders planned this week's order here. The cues come from the usual order, so
								check anything new.
							{:else}
								{real.header.length ? `${real.header.slice(1).join(' · ')}. ` : ''}The items are
								this week's{real.from === 'planning-center'
									? ', from the Planning Center plan'
									: ''}. The cues come from the usual order, so check anything new.
							{/if}
							{#if real.unplaced}
								{real.unplaced === 1 ? 'One line' : `${real.unplaced} lines`} of the document could not
								be placed and {real.unplaced === 1 ? 'is' : 'are'} left out here.
							{/if}
						</p>
						{#if docs.length}
							<Button
								variant={real.unplaced || real.byAi ? 'secondary' : 'quiet'}
								onclick={() => pickView('doc')}
							>
								Read the full document
							</Button>
						{/if}
					</div>
				{:else if anyWeek}
					<p class="note">
						This service's order of worship has not come in yet, so this is the usual order.
					</p>
				{/if}

				{#if !run && data.changed?.[service]}
					<!-- What the leader said when they published the usual order (package 5, Round 2). -->
					<p class="note"><strong>Changed:</strong> {data.changed[service]?.note}</p>
				{/if}

				{#if view === 'grid'}
					{#key service}
						<div
							class="console"
							class:hasbelow={service === 'Traditional' && !!data.blocking}
							use:measureAbove
							in:rise={{ duration: 160, y: 6 }}
						>
							<!-- The run list: sections as coloured headers, items under them. -->
							<nav
								class="runlist zone"
								aria-label="Run list"
								bind:this={railEl}
								use:glideMark={{ key: nowKey, selector: '.rl-row.now' }}
								style:--rl-n={items.length}
								style:--rl-heads={chips.length}
							>
								{#each chips as c (c.title)}
									<h2 class="rl-h" style:--bar="var(--sec-{c.tone})">
										<Icon name={sectionIcon(c.title)} size={18} stroke={2.2} />
										<span>{c.title}</span>
										<span class="rl-n">{c.count}</span>
									</h2>
									<ol class="rl">
										{#each items.slice(c.first, c.first + c.count) as i (i.n)}
											<li>
												<button
													type="button"
													class="rl-row sweep"
													class:on={at === i.n - 1}
													class:now={markOf(i.n - 1) === 'now'}
													class:upnext={markOf(i.n - 1) === 'next'}
													aria-current={at === i.n - 1 ? 'true' : undefined}
													style:--k="var(--k-{i.kind})"
													onclick={() => pickRail(i.n - 1)}
												>
													<span class="rl-num">{i.n}</span>
													<span class="rl-title" title={i.title}>{i.title}</span>
													{#if markOf(i.n - 1)}
														<span class="livemark {markOf(i.n - 1)}">
															{markOf(i.n - 1) === 'now' ? 'On now' : 'Next'}
														</span>
													{/if}
													<span class="rl-kind">
														<Icon name={KIND_ICON[i.kind]} size={16} stroke={2.4} /><span
															class="rl-word"
														>
															{kindLabel(i.kind)}
														</span>
													</span>
												</button>
											</li>
										{/each}
									</ol>
								{/each}
								<div class="rl-fade" aria-hidden="true"></div>
							</nav>

							<div class="centre">
								<!-- One section has nothing to jump between: the row goes to the tiles. -->
								<div
									class="strip"
									class:lone={chips.length < 2}
									role="group"
									aria-label="Sections"
									use:edgeFade
								>
									{#each chips as c (c.title)}
										<button
											type="button"
											class="chip sweep"
											class:on={curSection === c.index}
											aria-current={curSection === c.index ? 'true' : undefined}
											style:--bar="var(--sec-{c.tone})"
											onclick={() => pickChip(c.first)}
										>
											<Icon name={sectionIcon(c.title)} size={18} stroke={2.3} />
											<span>{c.title}</span>
											<span class="chip-n">{c.count}</span>
										</button>
									{/each}
								</div>
								<p class="cuekey">
									<span class="cuekey-i" style:--jc="var(--{job})">
										<Icon name={JOB_ICON[job]} size={14} stroke={2.4} />
									</span>
									A cue for {JOB_NAMES[job]} on this item
								</p>
								<div
									class="grid-scroll"
									bind:clientWidth={gridW}
									bind:clientHeight={gridH}
									use:glideMark={{ key: nowKey, selector: '.tile.now', outset: 3 }}
								>
									<ul
										class="cells"
										class:compact={fit.compact}
										data-tour="cue-grid"
										style:grid-template-columns={cols
											? `repeat(${left ? cols * left : cols}, minmax(0, 1fr))`
											: undefined}
										bind:this={gridEl}
										aria-label="Cue grid, {items.length} items"
									>
										{#each items as i, idx (i.n)}
											{@const cue = i.cues[job]}
											<li
												class="cell"
												data-tour={idx === 0 ? 'cue-tile' : undefined}
												style:grid-column={left
													? `span ${idx >= items.length - left ? cols : left}`
													: undefined}
											>
												<CueTile
													as="button"
													color="var(--k-{i.kind})"
													icon={KIND_ICON[i.kind]}
													picture={itemIcon(i.title, i.kind)}
													label={kindLabel(i.kind)}
													dense={fit.compact}
													num={i.n}
													group="var(--sec-{chips[sectionOf(chips, idx)].tone})"
													selected={at === idx}
													mark={markOf(idx)}
													past={onService && idx < run!.current}
													tag={cue && !worship ? `Cue for ${JOB_NAMES[job]}` : undefined}
													tagIcon={cue && !worship ? JOB_ICON[job] : undefined}
													tagColor="var(--{job})"
													tagCompact
													tabindex={at === idx ? 0 : -1}
													onclick={() => select(idx)}
													onkeydown={(e) => onTileKey(e, idx)}
													dataIndex={idx}
												>
													<!-- Named by what the tile shows (Now or Next, title, number, kind) plus the
												     section, never an aria-label, so voice control can say it (WCAG 2.5.3). -->
													<span class="t-title" class:long={i.title.length > 22}>{i.title}</span>
													{#if i.detail}<span class="t-detail">{i.detail}</span>{/if}
													<span class="visually-hidden">, {i.section}.</span>
												</CueTile>
											</li>
										{/each}
									</ul>
								</div>
							</div>

							<aside class="inspector zone" aria-label="Selected item" data-tour="order-inspector">
								{@render pager()}
								{#if cur}
									<div class="ins-body">
										{#key `${service}-${at}`}
											<div in:rise={{ duration: 170, y: 6 }}>
												<p class="ins-kind" style:--k="var(--k-{cur.kind})">
													<span class="kbadge">
														<Icon name={KIND_ICON[cur.kind]} size={16} stroke={2.4} />{kindLabel(
															cur.kind
														)}
													</span>
													<span class="ins-sec">{cur.n}. {cur.section}</span>
												</p>
												<h2 class="ins-title">{cur.title}</h2>
												{#if cur.detail}<p class="ins-meta">{cur.detail}</p>{/if}
												{#if cur.who || cur.where}
													<p class="ins-meta">{[cur.who, cur.where].filter(Boolean).join(' · ')}</p>
												{/if}
												{#if !worship}<h3 class="ins-h">What each job does here</h3>{/if}
												{@render cueRows(false)}
												<ItemWords
													words={cur.words}
													chart={cur.chart}
													bind:open={wordsOpen}
													panel
												/>
											</div>
										{/key}
										{#if !mineHere && data.mine.length && !worship}
											<p class="ins-meta">
												You are not on {JOB_NAMES[job]} this Sunday; the tile tags show that job's cues.
											</p>
										{/if}
									</div>
								{/if}
							</aside>
						</div>
					{/key}

					<!-- Phone: the inspector docks above the tab bar. While live the control strip takes
		     its place. -->
					{#if cur && !run}
						<div
							class="dock"
							style:bottom="calc({tabsH}px + env(safe-area-inset-bottom))"
							bind:clientHeight={dockH}
						>
							{#if expanded}
								<div class="dock-more" in:rise={{ duration: 170, y: 10 }}>
									{#key at}
										{@render cueRows(true)}
										<ItemWords words={cur.words} chart={cur.chart} bind:open={wordsOpen} panel />
									{/key}
								</div>
							{/if}
							<div class="dock-bar" data-tour="order-inspector">
								<button
									type="button"
									class="dock-main"
									aria-expanded={expanded}
									onclick={() => (expanded = !expanded)}
								>
									<span class="dock-top">
										<span class="readout">{at + 1} of {items.length}</span>
										<span class="dock-title">{cur.title}</span>
										<span class="dock-kind" style:--k="var(--k-{cur.kind})">
											<Icon name={KIND_ICON[cur.kind]} size={16} stroke={2.4} />{kindLabel(
												cur.kind
											)}
										</span>
									</span>
									<span class="dock-line">
										<span class="dock-cue" style:--jc="var(--{job})">
											<Icon name={JOB_ICON[job]} size={16} stroke={2.4} />
											{cur.cues[job] ?? `Nothing new for ${JOB_NAMES[job]}`}
										</span>
										<span class="dock-more-hint">
											<span class="chev" class:open={expanded}>
												<Icon name="chevron" size={16} stroke={2.4} />
											</span>{expanded ? 'Hide' : 'All jobs'}
										</span>
									</span>
								</button>
								<div class="dock-btns">
									<button
										type="button"
										class="pbtn icon sweep"
										disabled={at === 0}
										onclick={() => stepTo('prev')}
										aria-label="Previous item"
									>
										<span class="flip"><Icon name="arrow-right" size={20} stroke={2.4} /></span>
									</button>
									<button
										type="button"
										class="pbtn icon sweep"
										disabled={at === items.length - 1}
										onclick={() => stepTo('next')}
										aria-label="Next item"
									>
										<Icon name="arrow-right" size={20} stroke={2.4} />
									</button>
								</div>
							</div>
						</div>
					{/if}
				{:else if view === 'doc'}
					{#key service}
						<div in:rise={{ duration: 160, y: 6 }}>
							<PlannerDocs {docs} {service} />
						</div>
					{/key}
				{:else}
					<div class="stack" in:rise={{ duration: 160, y: 6 }}>
						{#key service}
							<div class="stack" in:rise={{ duration: 140 }}>
								<div class="listlayout">
									<nav class="jumpcard" aria-label="Running order">
										<Card
											title="Running order"
											figure="{items.length} items, tap to jump"
											pad="flush"
										>
											<ol class="jump">
												{#each items as i (i.n)}
													<li>
														<a href="#item-{i.n}" class="tap" onclick={(e) => jump(e, i.n)}>
															<span class="num" aria-hidden="true">{i.n}</span>
															<span>{i.title}</span>
														</a>
													</li>
												{/each}
											</ol>
										</Card>
									</nav>
									<div class="stack">
										{#each order.sections as sec (sec.title)}
											<Card title={sec.title} pad="flush">
												<ol class="ui-list sheet">
													{#each items.filter((i) => i.section === sec.title) as i (i.n)}
														{@const cue = i.cues[job]}
														<li class="item" id="item-{i.n}" tabindex="-1">
															<span class="num" aria-hidden="true">{i.n}</span>
															<div class="body">
																<p class="what">
																	<strong>{i.title}</strong>
																	{#if markOf(i.n - 1)}
																		<span class="livemark {markOf(i.n - 1)}">
																			{markOf(i.n - 1) === 'now' ? 'On now' : 'Next'}
																		</span>
																	{/if}
																	<span class="kbadge" style:--k="var(--k-{i.kind})">
																		<Icon
																			name={KIND_ICON[i.kind]}
																			size={16}
																			stroke={2.4}
																		/>{kindLabel(i.kind)}
																	</span>
																</p>
																{#if i.detail}<p class="meta">{i.detail}</p>{/if}
																{#if i.who || i.where}
																	<p class="meta">{[i.who, i.where].filter(Boolean).join(' · ')}</p>
																{/if}
																{#if worship}
																	<!-- No booth cues in the worship view. -->
																{:else if cue}
																	<p class="cue-line" style:--jc="var(--{job})">
																		<span class="jtag">
																			<Icon
																				name={JOB_ICON[job]}
																				size={16}
																				stroke={2.4}
																			/>{JOB_NAMES[job]}
																		</span>
																		<span>{cue}</span>
																	</p>
																{:else}
																	<p class="meta">Nothing new for {JOB_NAMES[job]}</p>
																{/if}
																<ItemWords words={i.words} chart={i.chart} />
															</div>
														</li>
													{/each}
												</ol>
											</Card>
										{/each}
										{#if !mineHere && data.mine.length && !worship}
											<p class="meta">
												You are not on {JOB_NAMES[job]} this Sunday; these are that job's cues.
											</p>
										{/if}
										<Card
											title="On the team"
											figure={data.date ? longDate(data.date) : undefined}
											pad="flush"
										>
											{#if team}
												<ul class="ui-list">
													{#each team as m, i (m.role + i)}
														<li class="item team">
															<Avatar name={m.name} size={32} open={m.needed} />
															<span class="name">
																{m.needed ? 'Open' : m.you ? `You (${m.name})` : m.name}
															</span>
															<JobCell job={m.tone} name={m.role} />
														</li>
													{/each}
												</ul>
											{:else}
												<p class="note pad">
													{data.date
														? `No ${serviceName(service)} service on the rota for ${longDate(data.date)}.`
														: 'Nothing on the rota in the next few weeks.'}
												</p>
											{/if}
										</Card>
									</div>
								</div>
							</div>
						{/key}
					</div>
				{/if}

				{#if service === 'Traditional' && data.blocking && view !== 'doc'}
					{@const chart = data.blocking.chart}
					{@const cols = chart.head
						.map((h, i) => ({ h, i }))
						.filter(({ i }) => chart.rows.some((r) => r[i]))}
					<Card title="Blocking chart" figure="Received {receivedLabel(data.blocking.receivedAt)}">
						<DocTable
							label="Blocking chart"
							head={cols.map((c) => c.h)}
							rows={chart.rows.map((r) => cols.map((c) => r[c.i] ?? ''))}
							kinds
						/>
						<p class="meta">
							<a href="/worship-team/{data.blocking.id}?download">Download the Word file</a>
						</p>
					</Card>
				{/if}
			{/if}
		</div>
		{#if run}
			<LiveDock
				{lr}
				{picked}
				onpicked={() => {
					picked = null;
					follow = true;
				}}
				{browsing}
				onnow={backToNow}
				peek={browsing && cur
					? `Looking at ${cur.n}. ${cur.title}: ${cur.cues[job] ?? 'nothing new'}`
					: ''}
			/>
		{/if}
	</div>
</div>

<style>
	/* ---- Inside the service page (`bare`): the page's header and tabs are above, so there is no
	   full-window console and no page title; the order keeps a status line and its choices. ---- */
	.barehead {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--s-3);
	}
	.barestatus {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	/* A phone: the status line on its own, About and Options side by side under it. */
	@media (max-width: 719.98px) {
		.barestatus {
			flex-basis: 100%;
		}
		.optbtn {
			margin-inline-start: auto;
		}
	}
	/* ---- Live: the Now panel and the control strip take their room from the console. ---- */
	/* A live list view or phone: the content scrolls in a frame that ends above the strip. */
	.oframe,
	.oscroll {
		display: contents;
	}
	.oframe.live {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		height: var(--fit-h, auto);
		min-height: 0;
	}
	.oframe.live .oscroll {
		display: flex;
		flex-direction: column;
		flex: 1 1 0;
		gap: var(--gutter);
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--s-1);
		margin: calc(var(--s-1) * -1);
	}
	.livemark {
		display: inline-block;
		margin-left: var(--s-2);
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		white-space: nowrap;
	}
	.livemark.now {
		background: var(--acc);
		color: var(--btnink);
	}
	.livemark.next {
		box-shadow: var(--ring-acc);
		color: var(--acc);
	}
	.islive.gridmode {
		padding-bottom: var(--gutter);
	}
	@media (max-width: 719.98px) {
		.ownjob .controls,
		.ownjob .optbtn,
		.ownjob .about {
			display: none;
		}
	}
	@media (min-width: 1024px) {
		.islive .console {
			min-height: 17rem;
		}
	}

	/* ---- Header: title and status on one line, the lede in a disclosure, one row of controls. */
	.oc {
		--oc-gap: var(--s-3);
		gap: var(--oc-gap);
		padding-bottom: var(--gutter);
	}
	.flip {
		display: inline-flex;
		transform: scaleX(-1);
	}
	.about {
		position: relative;
	}
	.optsheet {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--s-4);
		padding-bottom: var(--s-4);
	}
	.about summary {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		color: var(--acc);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
		list-style: none;
	}
	.about summary::-webkit-details-marker {
		display: none;
	}
	.about summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.pop {
		position: absolute;
		z-index: var(--z-menu);
		top: 100%;
		left: 0;
		width: min(26rem, calc(100vw - 2 * var(--gutter)));
		margin: 0;
		padding: var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-3);
		color: var(--ink2);
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-2) var(--s-3);
	}
	.livebtns {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-left: auto;
	}
	.livebtns:empty {
		display: none;
	}
	.cuefield {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.cuekey {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.cuekey-i {
		display: inline-grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 50%;
		background: var(--jc);
		color: var(--kink);
	}
	.note {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* A note with one action: the words take the width, the button sits beside or under them. */
	.note.withact {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
	}
	.note.withact p {
		margin: 0;
		flex: 1 1 18rem;
		min-width: 0;
	}
	.note.pad {
		padding: var(--s-4) var(--s-5);
	}
	/* "Read by AI, check it": icon, hue and words (semantics.ts), never colour alone. */
	.aimark {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		margin-right: var(--s-2);
		padding: var(--s-h) var(--s-3);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		vertical-align: middle;
	}
	.aimark :global(svg) {
		color: var(--hue);
	}
	.meta {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}

	/* ---- The three zones. Desktop: they fill the height left under the header. ---- */
	.console {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		min-width: 0;
	}
	.zone {
		min-width: 0;
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--e-1);
	}
	.runlist,
	.dock {
		display: none;
	}
	.centre {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
		min-height: 0;
	}
	.inspector {
		display: none;
	}

	/* The group strip: one chip per section, a saturated bar with icon, word and count. */
	.strip {
		display: flex;
		gap: var(--s-2);
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
		padding: var(--s-1);
		margin: calc(var(--s-1) * -1);
	}
	.strip::-webkit-scrollbar {
		display: none;
	}
	.chip {
		position: relative;
		flex: 1 0 auto;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--bar);
		color: var(--kink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		white-space: nowrap;
		cursor: pointer;
		--sweep-c: var(--faceink);
		transition:
			transform var(--dur-1) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	.chip:hover {
		transform: translateY(-1px);
	}
	.chip:active {
		transform: scale(0.97);
	}
	.chip.on {
		box-shadow:
			0 0 0 2px var(--bg),
			0 0 0 4px var(--bar); /* raw-ok: cut-out in the page colour, not the card colour */
	}
	.chip:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}
	@media (max-width: 1439px) and (min-width: 1024px) /* raw-ok: wide tier */ {
		.chip-n {
			display: none;
		}
	}
	.chip-n {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--kink) 18%, transparent);
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
	}

	/* The tiles: 2 across on a phone, auto-fit so they widen to fill the row. */
	.grid-scroll {
		min-height: 0;
		min-width: 0;
		padding: var(--s-1h);
		margin: calc(var(--s-1h) * -1);
	}
	.cells {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		grid-auto-rows: minmax(7.5rem, 1fr);
		gap: var(--s-2);
		align-items: stretch;
	}
	.cell {
		min-width: 0;
		min-height: 0;
		display: flex;
	}
	:global(.t-title) {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		overflow-wrap: break-word;
		hyphens: auto;
	}
	/* A long title steps down to 16px (never lower) so it keeps its words. */
	:global(.t-title.long) {
		font-size: var(--t-base);
	}
	:global(.t-detail) {
		font-size: var(--t-sm);
		line-height: var(--lh-head);
		opacity: 0.88;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	:root[data-text='large'] .cells {
		grid-auto-rows: minmax(8rem, 1fr);
	}
	@media (max-width: 479.98px) {
		:root[data-text='large'] .cells {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (min-width: 640px) {
		.cells {
			grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		}
	}

	/* ---- Phone dock: the inspector above the tab bar. ---- */
	.gridmode .dock {
		display: block;
	}
	.gridmode {
		padding-bottom: calc(var(--oc-dock, 0px) + var(--s-4));
	}
	.dock {
		position: fixed;
		left: 0;
		right: 0;
		z-index: var(--z-sticky);
		background: var(--sf);
		box-shadow: /* raw-ok: upward dock shadow, no elevation token points up */
			0 -1px 0 var(--ln),
			0 -8px 20px rgb(0 0 0 / 0.12);
	}
	.dock-bar {
		display: flex;
		align-items: stretch;
		gap: var(--s-2);
		padding: var(--s-2) var(--gutter);
	}
	.dock-main {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: var(--s-h);
		padding: var(--s-1) var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.dock-main:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
	}
	.dock-top {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		color: var(--ink3);
		font-weight: var(--w-semi);
	}
	.dock-kind,
	.kbadge {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		padding: 1px var(--s-2) 1px var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--k);
		color: var(--kink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.dock-title {
		flex: 1;
		min-width: 0;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		color: var(--ink);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* Two lines in all: where you are and the title, then your cue and the way to the other jobs. */
	.dock-line {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.dock-cue {
		flex: 1;
		min-width: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
		line-height: var(--lh-snug);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.dock-cue :global(svg) {
		color: var(--jc);
		vertical-align: -3px;
		margin-right: var(--s-1);
	}
	.dock-more-hint {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--acc);
	}
	.chev {
		display: inline-flex;
		transform: rotate(90deg);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.chev.open {
		transform: rotate(-90deg);
	}
	.dock-btns {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	/* A thumb in a dim booth: Previous and Next are the large control (56px, 64px in Large
	   text) on touch; the item text takes the rest of the row. */
	@media (pointer: coarse) {
		/* The text gives way to the buttons, never the other way round. */
		.dock-main {
			grid-template-columns: minmax(0, 1fr);
		}
		.dock-top {
			min-width: 0;
		}
		/* Large text: the title gets its own two lines; the kind is on the tile above. */
		:global(:root[data-text='large']) .dock-top {
			flex-wrap: wrap;
			gap: 0 var(--s-2);
		}
		:global(:root[data-text='large']) .dock-title {
			flex: 1 0 100%;
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			white-space: normal;
		}
		:global(:root[data-text='large']) .dock-kind {
			display: none;
		}
		.dock-btns .pbtn.icon {
			flex: none;
			width: var(--btn-h-xl);
			min-width: var(--btn-h-xl);
			height: var(--btn-h-xl);
			min-height: var(--btn-h-xl);
		}
	}
	.dock-more {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 100%;
		max-height: 55dvh;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--s-3) var(--gutter);
		background: var(--sf);
		box-shadow: 0 -8px 20px rgb(0 0 0 / 0.12); /* raw-ok: upward dock shadow, no elevation token points up */
		border-bottom: 1px solid var(--ln);
	}

	/* Prev and Next. */
	.pbtn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		min-width: var(--btn-h);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--accbg);
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		cursor: pointer;
		transition: transform var(--dur-1) var(--ease-out);
	}
	.pbtn.icon {
		padding: 0;
		width: var(--btn-h-lg);
		min-height: var(--btn-h-lg);
	}
	.pbtn:active:not(:disabled) {
		transform: scale(0.96);
	}
	.pbtn:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.pbtn:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.pager {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.of {
		white-space: nowrap;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}

	/* Cue rows (the inspector and the phone dock). */
	.cues {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.cue {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
		padding: var(--s-2) var(--s-3) var(--s-2) var(--s-2);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: inset 4px 0 0 var(--jc);
	}
	.cue.yours {
		background: var(--sf);
		box-shadow: /* raw-ok: stripe plus ring in the per-instance job colour */
			inset 4px 0 0 var(--jc),
			inset 0 0 0 2px var(--jc);
	}
	.jico {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		margin-left: var(--s-1);
		border-radius: var(--r-sm);
		background: var(--jc);
		color: var(--kink);
	}
	.jbody {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.jname {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-h) var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--jc);
	}
	.yourjob {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--jc);
		color: var(--kink);
		font-size: var(--t-xs);
	}
	.jwho {
		color: var(--ink3);
		font-weight: var(--w-semi);
	}
	.jcue {
		color: var(--ink);
		line-height: var(--lh-snug);
	}
	.jnone {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	/* Jobs with nothing to do on this item: one line of job tags, not a row each. */
	.quiet {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		margin: var(--s-2) 0 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}

	/* ---- List view (the old run sheet). ---- */
	.listlayout {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	.jump {
		list-style: none;
		margin: 0;
		padding: 0;
		max-height: 16rem;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.jump a {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: var(--s-2) var(--s-5);
		color: var(--ink);
		text-decoration: none;
	}
	.jump a:hover,
	.jump a:active {
		background: var(--sf2);
	}
	.jump li + li {
		border-top: 1px solid var(--ln);
	}
	.item:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	:global(.item.landed) {
		animation: landed var(--dur-3) var(--ease-out);
	}
	@keyframes landed {
		from {
			background: var(--skybg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		:global(.item.landed) {
			animation: none;
		}
		.chip,
		.chev,
		.pbtn {
			transition: none;
		}
		.chip:hover,
		.chip:active {
			transform: none;
		}
	}
	.item {
		display: flex;
		align-items: flex-start;
		gap: var(--s-4);
		padding: var(--s-4) var(--s-5);
	}
	.item.team {
		align-items: center;
	}
	.name {
		flex: 1;
		min-width: 0;
		font-weight: var(--w-semi);
	}
	.num {
		flex-shrink: 0;
		min-width: 2ch;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}
	.body {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.what,
	.cue-line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
	}
	.what strong {
		font-size: var(--t-md);
	}
	.cue-line {
		margin-top: var(--s-1);
	}
	.jtag {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		padding: 1px var(--s-2) 1px var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--jc);
		color: var(--kink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.listlayout {
			grid-template-columns: 17rem minmax(0, 1fr);
			align-items: start;
		}
		.jumpcard {
			position: sticky;
			top: calc(var(--rail-top, 0px) + var(--gutter));
		}
		.jump {
			max-height: calc(100dvh - 8rem);
		}
	}

	/* ---- Desktop console: three zones, the full height under the header, no page scroll. ---- */
	@media (min-width: 1024px) {
		.bare.gridmode {
			min-height: 0;
		}
		.bare .console {
			flex: none;
			height: clamp(30rem, calc(100dvh - 2 * var(--frame) - var(--rail-h) - 14rem), 52rem);
		}
		.gridmode {
			padding-bottom: var(--gutter);
			/* The page is the window less the frame and the rail; the console takes what the header leaves. */
			min-height: calc(100dvh - 2 * var(--frame) - var(--rail-h));
		}
		.gridmode .dock {
			display: none;
		}
		.console {
			flex: 1 1 0;
			/* Compact rows fit three rows of tiles in this, so a short window does not scroll the page. */
			min-height: 20rem;
			grid-template-columns: minmax(0, 1fr) 17rem;
			grid-template-rows: minmax(0, 1fr);
			align-items: stretch;
		}
		/* The blocking chart follows the console: the console keeps the first window to itself and
		   the chart is one page scroll below, instead of squeezing the console to its minimum. */
		.console.hasbelow {
			flex: none;
			height: max(
				20rem,
				calc(100dvh - 2 * var(--frame) - var(--rail-h) - var(--oc-above, 9rem) - var(--gutter))
			);
		}
		.inspector {
			display: flex;
			flex-direction: column;
			gap: var(--s-3);
			min-height: 0;
			padding: var(--s-3);
		}
		/* The cue panel is tighter than the phone dock, so four jobs fit a short window. */
		.inspector {
			gap: var(--s-2);
		}
		.inspector .cues {
			gap: var(--s-1);
		}
		.inspector .cue {
			padding-block: var(--s-1h);
		}
		.inspector .ins-h {
			margin: var(--s-2) 0 var(--s-1);
		}
		.ins-body {
			flex: 1;
			min-height: 0;
			/* No overscroll containment in the console zones: with the blocking chart below, the wheel
			   must carry on to the page when a zone has nothing (more) to scroll. */
			overflow-y: auto;
			padding: var(--s-1);
			margin: calc(var(--s-1) * -1);
		}
		.grid-scroll {
			flex: 1;
			overflow-y: auto;
		}
		.cells {
			height: 100%;
			grid-auto-rows: minmax(7.5rem, 1fr);
			grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
		}
		/* A short window: compact rows (COMPACT_ROW in cue-grid.ts) so every item shows at once.
		   The title keeps 16px and two lines; the detail line is in the inspector. */
		.cells.compact {
			grid-auto-rows: minmax(5.5rem, 1fr);
		}
		.cells.compact :global(.t-title) {
			font-size: var(--t-base);
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
		.cells.compact :global(.t-detail) {
			display: none;
		}
		.strip.lone {
			display: none;
		}
		.pbtn {
			padding: 0 var(--s-3);
		}
	}
	/* The run list only from 1536px wide and 800px tall: below that the strip and the grid take
	   its width (a short window needs the width for more tiles across, so nothing scrolls). */
	@media (min-width: 1536px) and (min-height: 800px) /* raw-ok: wide tier */ {
		.console {
			grid-template-columns: 16.5rem minmax(0, 1fr) 18rem;
		}
		.runlist {
			display: block;
			container-type: size;
			--rl-head: 1.875rem;
			--rl-tight: calc(var(--btn-h) * 0.8);
			min-height: 0;
			overflow-y: auto;
		}
	}

	/* The run list. */
	.rl-h {
		position: sticky;
		top: 0;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		min-height: var(--rl-head);
		padding: var(--s-h) var(--s-3);
		background: var(--bar);
		color: var(--kink);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.rl-h span:nth-of-type(1) {
		flex: 1;
	}
	.rl-n {
		font-variant-numeric: tabular-nums;
	}
	.rl {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.rl-row {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		width: 100%;
		/* The rows share the column's height: the usual control height when there is room, down to
		   four fifths of it (32px, 42px in Large text) before the list scrolls. */
		min-height: clamp(
			var(--rl-tight),
			calc((100cqh - var(--rl-heads, 0) * var(--rl-head) - 1rem) / var(--rl-n, 1)),
			var(--btn-h)
		);
		padding: 0 var(--s-3);
		/* Following the selection, a row stops clear of the sticky section header and the fade. */
		scroll-margin-block: var(--rl-head, 0px) 1rem;
		border: 0;
		border-left: 4px solid transparent;
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		--sweep-c: var(--k);
		transition:
			background-color var(--dur-2) var(--ease-out),
			border-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.rl-row:hover {
		background: var(--sf2);
	}
	.rl-row.on {
		background: var(--accbg);
		border-left-color: var(--k);
		font-weight: var(--w-bold);
	}
	/* Live: the row on now is filled, the one next is tinted (a word beside each: "On now", "Next"). */
	.rl-row.upnext {
		background: var(--accbg);
		border-left-color: var(--acc);
	}
	.rl-row.now {
		background: var(--acc);
		border-left-color: var(--k);
		color: var(--btnink);
		font-weight: var(--w-bold);
	}
	/* While the live marker glides in (glideMark), the row waits plain, then fills. */
	.rl-row.now:global([data-gliding]) {
		background: transparent;
		color: var(--ink);
	}
	.rl-row.now .rl-num {
		color: inherit;
	}
	.rl-row.now :global(.livemark.now),
	.rl-row.now .livemark.now {
		background: var(--btnink);
		color: var(--acc);
	}
	.rl-row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.rl-num {
		flex: none;
		min-width: 2ch;
		color: var(--ink3);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
	}
	.rl-title {
		flex: 1;
		min-width: 0;
		line-height: var(--lh-head);
		/* One line: the full title is on the tile and in the inspector (and in the tooltip). */
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.rl-row .livemark {
		flex: none;
		margin-left: 0;
	}
	/* Touch keeps the full control height. */
	@media (pointer: coarse) {
		.runlist {
			--rl-tight: var(--btn-h);
		}
	}
	.rl-fade {
		position: sticky;
		bottom: 0;
		height: 1rem;
		background: linear-gradient(transparent, var(--sf));
		pointer-events: none;
	}
	.rl-kind {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding: 1px var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--k);
		color: var(--kink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.rl-word {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* Inspector. */
	.ins-kind {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		color: var(--ink3);
		font-weight: var(--w-semi);
	}
	.ins-title {
		margin: 0 0 var(--s-2);
		font-size: var(--t-lg);
		line-height: var(--lh-head);
		font-weight: var(--w-bold);
		overflow-wrap: anywhere;
	}
	.ins-meta {
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.ins-h {
		margin: var(--s-3) 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink3);
		text-transform: uppercase;
		letter-spacing: var(--track-caps);
	}
	@media (max-width: 1023.98px) {
		.pw {
			display: none;
		}
	}
	@media (max-width: 719.98px) {
		.controls {
			width: 100%;
		}
		.controls :global(fieldset:first-child) {
			width: 100%;
		}
		.cuefield {
			flex: 1 1 100%;
			min-width: 0;
		}
		.cuefield :global(fieldset) {
			flex: 1;
			display: grid;
			grid-template-columns: 1fr 1fr;
		}
	}
</style>
