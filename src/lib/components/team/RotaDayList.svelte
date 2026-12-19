<script lang="ts">
	// The full rota on a phone (below 1024px; the card grid and RotaGrid take over from there).
	// One Sunday on screen, never the year: "Your next Sundays" (your own next three), a strip of
	// Sundays that scrolls inside itself, then the picked Sunday's whole team with your own jobs
	// lifted to a "You" block. "See one person's Sundays" opens a picker and then that person's
	// agenda in place of the day (`?view=person&who=`). The picked Sunday is `?date=`, read on
	// the client from data already loaded, so changing it asks the server nothing.
	// The strip's two-line chips (weekday over day) are drawn here: the kit's `Chip` is one line.
	// Only what `full-rota.ts` lets through reaches this: names, jobs, standby, learning, notes.
	// docs/DESIGN.md "Full rota on a phone".
	import { serviceName } from '#lib/catalog.js';
	import { orderedServiceIds } from '#lib/service-sort.js';
	import { cubicOut } from 'svelte/easing';
	import type { TransitionConfig } from 'svelte/transition';
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import DateTile from './DateTile.svelte';
	import { edgeFade } from '#lib/edge-fade.js';
	import { DUR, prefersReducedMotion } from '#lib/motion.js';
	import { dayDate, shortDate } from '#lib/team.js';
	import type { JobTone } from '#lib/team.js';
	import {
		Avatar,
		Badge,
		Button,
		EmptyState,
		Field,
		FootLink,
		IconButton,
		JobCell,
		ListRow,
		PersonLink,
		Sheet,
		StatusChip
	} from '#lib/components/ui/index.js';
	import type { RotaDay, RotaMonth, RotaPerson } from '#lib/full-rota.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

	let {
		months,
		people,
		me,
		links,
		dateHref,
		past = false,
		view,
		who = null
	}: {
		months: RotaMonth[];
		people: RotaPerson[];
		/** The reader's rota name. */
		me: string;
		links: { profiles: boolean; jobs: boolean };
		/** A day's service page (`/my/schedule/<date>`). */
		dateHref: (date: string) => string;
		past?: boolean;
		view: 'sunday' | 'person';
		/** A rota name the server found in `people`, or null. */
		who?: string | null;
	} = $props();

	const days = $derived(months.flatMap((m) => m.days));
	const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
	const weekday = (iso: string) =>
		at(iso).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
	const monthShort = (iso: string) =>
		at(iso).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });

	// A day's key in the URL: its date, or its id when two services share one date.
	const keyOf = (d: RotaDay) =>
		days.filter((x) => x.date === d.date).length > 1 && days.find((x) => x.date === d.date) !== d
			? d.id
			: d.date;
	const asked = $derived(page.url.searchParams.get('date') ?? '');
	const day = $derived(days.find((d) => d.id === asked || d.date === asked) ?? days[0]);
	const index = $derived(day ? days.indexOf(day) : -1);

	function hrefFor(change: Record<string, string | null>) {
		const u = new URL(page.url.href);
		for (const [k, v] of Object.entries(change)) {
			if (v) u.searchParams.set(k, v);
			else u.searchParams.delete(k);
		}
		return u.search || u.pathname;
	}
	const dayHref = (d: RotaDay) => hrefFor({ date: keyOf(d), view: 'sunday', who: null });

	// Earlier and later by the calendar: the Earlier view lists newest first.
	const earlier = $derived(past ? days[index + 1] : days[index - 1]);
	const later = $derived(past ? days[index - 1] : days[index + 1]);
	const lastDay = $derived(!!day && !later);

	// Which way the day slides in.
	let travel = $state(1);
	let lastIndex = -1;
	$effect.pre(() => {
		if (lastIndex >= 0 && index !== lastIndex) travel = index > lastIndex !== past ? 1 : -1;
		lastIndex = index;
	});
	function swap(_node: Element): TransitionConfig {
		const calm = prefersReducedMotion();
		return {
			duration: DUR.swap,
			easing: cubicOut,
			css: (t) =>
				calm ? `opacity: ${t}` : `opacity: ${t}; transform: translateX(${(1 - t) * 16 * travel}px)`
		};
	}

	// The strip brings the picked Sunday into view inside itself (never scrolls the page).
	let strip = $state<HTMLElement>();
	$effect(() => {
		void index;
		const row = strip;
		const on = row?.querySelector<HTMLElement>('[aria-current]');
		if (!row || !on) return;
		const pad = 40;
		if (on.offsetLeft < row.scrollLeft + pad) row.scrollLeft = Math.max(0, on.offsetLeft - pad);
		else if (on.offsetLeft + on.offsetWidth > row.scrollLeft + row.clientWidth - pad)
			row.scrollLeft = on.offsetLeft + on.offsetWidth - row.clientWidth + pad;
	});
	// Arrow keys move along the strip, as in a tab row.
	function stripKeys(e: KeyboardEvent) {
		if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
		const all = [...(strip?.querySelectorAll<HTMLElement>('a') ?? [])];
		const i = all.indexOf(document.activeElement as HTMLElement);
		if (i < 0) return;
		e.preventDefault();
		const to =
			e.key === 'Home'
				? 0
				: e.key === 'End'
					? all.length - 1
					: Math.min(all.length - 1, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1)));
		all[to]?.focus();
	}

	// Your next Sundays: the reader's own next three (Coming up only).
	const mine = $derived(people.find((p) => p.mine));
	const myDays = $derived(past ? [] : (mine?.days ?? []));
	const partWords = (d: RotaPerson['days'][number]) => d.jobs.join(', ');
	const partTone = (d: RotaPerson['days'][number]): JobTone | 'none' => {
		const t = d.parts.find((p) => JOBS.includes(p.tone))?.tone;
		return (t as JobTone | undefined) ?? 'none';
	};
	const JOBS = ['sound', 'pp', 'stream', 'cam', 'photo', 'video'];
	const hrefOfDate = (id: string, date: string) => {
		const d = days.find((x) => x.id === id);
		return d ? dayHref(d) : hrefFor({ date, view: 'sunday', who: null });
	};

	// The picked Sunday, grouped by service, then the whole-day jobs.
	const shown = (d: RotaDay, service: string) =>
		d.jobs.filter(
			(j) => j.service === service && j.name !== '—' && !(service === 'Both services' && !j.name)
		);
	const groups = $derived(
		day
			? [...orderedServiceIds(true, day.date), 'Both services']
					.map((service) => ({ service, jobs: shown(day, service) }))
					.filter((g) => g.jobs.length)
			: []
	);
	// A special with jobs at one service only is its own service, not the one it started from.
	const oneOff = $derived(
		!!day?.special && groups.filter((g) => g.service !== 'Both services').length <= 1
	);
	const myJobs = $derived(day ? day.jobs.filter((j) => j.mine) : []);
	const myExtras = $derived(
		day ? [day.standby === me && 'Standby', day.learning === me && 'Learning'].filter(Boolean) : []
	);

	const PATH_JOB: Record<Job, string> = {
		sound: 'sound',
		pp: 'pro',
		stream: 'stream',
		cam: 'camera',
		photo: 'photo',
		video: 'video'
	};
	const jobHref = (tone: string) =>
		links.jobs ? `/my/learn/paths?job=${PATH_JOB[tone as Job] ?? 'sound'}` : undefined;
	const profileHref = (name: string) =>
		!links.profiles
			? undefined
			: name === me
				? '/my/details#profile'
				: `/my/team/people?who=${encodeURIComponent(name)}`;

	// One person's Sundays. `view=person` with nobody named starts on the reader.
	const person = $derived(
		view === 'person' ? (people.find((p) => p.name === who) ?? (who ? undefined : mine)) : undefined
	);
	type Line =
		| { kind: 'on'; id: string; date: string; words: string; tone: JobTone | 'none'; note: string }
		| { kind: 'gap'; id: string; words: string };
	const agenda = $derived.by((): Line[] => {
		if (!person) return [];
		const on = new Map(person.days.map((d) => [d.id, d]));
		const out: Line[] = [];
		let gap: RotaDay[] = [];
		const flush = () => {
			if (!gap.length) return;
			const a = shortDate(gap[0].date);
			const b = shortDate(gap[gap.length - 1].date);
			out.push({
				kind: 'gap',
				id: `gap-${gap[0].id}`,
				words: gap.length === 1 ? `Not on ${a}` : `Not on ${a} to ${b}`
			});
			gap = [];
		};
		for (const d of days) {
			const p = on.get(d.id);
			if (!p) {
				gap.push(d);
				continue;
			}
			flush();
			out.push({
				kind: 'on',
				id: d.id,
				date: d.date,
				words: partWords(p),
				tone: partTone(p),
				note: d.note
			});
		}
		flush();
		return out;
	});
	const possessive = (name: string) => (name.endsWith('s') ? `${name}'` : `${name}'s`);

	// The picker: a search box over everyone on the rota in this span, the reader first.
	let picking = $state(false);
	let query = $state('');
	const found = $derived(
		people.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
	);
	// A link from elsewhere to `?view=person` with nobody the phone can show: open the picker.
	$effect(() => {
		if (view === 'person' && !person && matchMedia('(max-width: 1023.98px)').matches)
			picking = true;
	});
	// Kit links that change only the address: keep the scroll and the history entry.
	const STAY: Record<string, string> = {
		'data-sveltekit-reset': 'false',
		'data-sveltekit-replacestate': ''
	};
</script>

{#snippet whoCell(name: string)}
	<PersonLink {name} you={name === me} size={24} href={profileHref(name)} />
{/snippet}

<div class="rdl">
	{#if person}
		<header class="phead">
			<h2 class="ptitle">{person.mine ? 'Your Sundays' : `${possessive(person.name)} Sundays`}</h2>
			<div class="cluster">
				<Button
					variant="secondary"
					size="sm"
					href={hrefFor({ view: 'sunday', who: null })}
					{...STAY}
				>
					Back to everyone
				</Button>
				<Button variant="quiet" size="sm" onclick={() => (picking = true)}>Someone else</Button>
			</div>
		</header>
		<ul class="ui-list agenda">
			{#each agenda as line (line.id)}
				{#if line.kind === 'gap'}
					<li class="gap">{line.words}</li>
				{:else}
					<li class="arow">
						<DateTile date={line.date} tone={line.tone} />
						<span class="atext">
							<span class="awords">{line.words}</span>
							<span class="ameta">{dayDate(line.date)}{line.note ? `, ${line.note}` : ''}</span>
						</span>
					</li>
				{/if}
			{/each}
		</ul>
		<EmptyState
			variant="end"
			title={past ? 'That is everything in the past year.' : 'That is everything coming up.'}
		/>
	{:else if day}
		{#if myDays.length}
			<section class="next" aria-labelledby="rdl-next">
				<h2 id="rdl-next" class="ntitle">Your next Sundays</h2>
				<ul class="ui-list">
					{#each myDays.slice(0, 3) as d (d.id)}
						<li>
							<a
								class="nrow"
								href={hrefOfDate(d.id, d.date)}
								data-sveltekit-reset="false"
								data-sveltekit-replacestate
							>
								<DateTile date={d.date} tone={partTone(d)} />
								<span class="atext">
									<span class="awords">{partWords(d)}</span>
									<span class="visually-hidden">{dayDate(d.date)}</span>
								</span>
							</a>
						</li>
					{/each}
				</ul>
				{#if myDays.length > 3}
					<a
						class="more"
						href={hrefOfDate(myDays[3].id, myDays[3].date)}
						data-sveltekit-reset="false"
						data-sveltekit-replacestate
					>
						and {myDays.length - 3} more
					</a>
				{/if}
			</section>
		{/if}

		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<nav
			class="strip"
			aria-label={past ? 'Earlier Sundays' : 'Sundays coming up'}
			bind:this={strip}
			use:edgeFade
			onkeydown={stripKeys}
		>
			{#each days as d, i (d.id)}
				{@const on = d === day}
				<a
					class="sd"
					class:on
					class:mstart={i === 0 || days[i - 1].date.slice(0, 7) !== d.date.slice(0, 7)}
					href={dayHref(d)}
					aria-current={on ? 'date' : undefined}
					data-sveltekit-reset="false"
					data-sveltekit-replacestate
				>
					<span class="mo" aria-hidden="true">
						{i === 0 || days[i - 1].date.slice(0, 7) !== d.date.slice(0, 7)
							? monthShort(d.date)
							: ''}
					</span>
					<span class="wd" aria-hidden="true">{weekday(d.date)}</span>
					<span class="dn" aria-hidden="true">{at(d.date).getUTCDate()}</span>
					<span class="tag" aria-hidden="true">{d.mine ? 'You' : d.special ? 'Special' : ''}</span>
					<span class="visually-hidden">
						{dayDate(d.date)}{d.mine ? (past ? ', you were on' : ', you are on') : ''}{d.special
							? ', special service'
							: ''}
					</span>
				</a>
			{/each}
		</nav>

		<div class="whose">
			<Button variant="quiet" size="sm" icon="user" onclick={() => (picking = true)}>
				See one person's Sundays
			</Button>
		</div>

		{#key day.id}
			<section class="day" aria-labelledby="rdl-day" in:swap>
				<div class="dline">
					{#if earlier}
						<IconButton
							label="Previous Sunday"
							icon="arrow-left"
							href={dayHref(earlier)}
							{...STAY}
						/>
					{:else}<span class="nobtn" aria-hidden="true"></span>{/if}
					<h2 id="rdl-day" class="dtitle">{dayDate(day.date)}</h2>
					{#if later}
						<IconButton label="Next Sunday" icon="arrow-right" href={dayHref(later)} {...STAY} />
					{:else}<span class="nobtn" aria-hidden="true"></span>{/if}
				</div>
				<div class="dmeta">
					{#if day.note}<p class="note">{day.note}</p>{/if}
					{#if day.changed}<Badge>Changed</Badge>{/if}
					{#if !past}
						{#if day.open}
							<StatusChip state="state-needed" variant="dashed" label="{day.open} needed" />
						{:else}
							<StatusChip label="All filled" icon="check" />
						{/if}
					{/if}
				</div>

				{#if myJobs.length || myExtras.length}
					<div class="you">
						<h3 class="yh">You</h3>
						<ul class="ui-list">
							{#each myJobs as j (j.key)}
								<li class="jrow">
									<JobCell job={j.tone as Job} name={j.job} href={jobHref(j.tone)} />
									{#if !oneOff}<span class="svc">{serviceName(j.service)}</span>{/if}
								</li>
							{/each}
							{#each myExtras as x (x)}
								<li class="jrow"><span class="plainjob">{x}</span></li>
							{/each}
						</ul>
					</div>
				{/if}

				{#each groups as g (g.service)}
					{#if !oneOff}<h3 class="gh">{serviceName(g.service)}</h3>{/if}
					<ul class="ui-list">
						{#each g.jobs as j (j.key)}
							<li class="jrow">
								<JobCell job={j.tone as Job} name={j.job} href={jobHref(j.tone)} />
								<span class="trail">
									{#if j.mine}
										<span class="quiet">You</span>
									{:else if j.name}
										{@render whoCell(j.name)}
									{:else if past}
										<StatusChip label="Nobody" variant="dashed" />
									{:else}
										<StatusChip state="state-needed" variant="dashed" />
									{/if}
								</span>
							</li>
						{/each}
					</ul>
				{/each}

				{#if day.standby || day.learning}
					<ul class="ui-list foot">
						{#if day.standby}
							<li class="jrow">
								<span class="plainjob">Standby</span>
								<span class="trail">
									{#if day.standby === me}<span class="quiet">You</span>{:else}
										{@render whoCell(day.standby)}
									{/if}
								</span>
							</li>
						{/if}
						{#if day.learning}
							<li class="jrow">
								<span class="plainjob">Learning</span>
								<span class="trail">
									{#if day.learning === me}<span class="quiet">You</span>{:else}
										{@render whoCell(day.learning)}
									{/if}
								</span>
							</li>
						{/if}
					</ul>
				{/if}

				<FootLink href={dateHref(day.date)} label="Open this service" />
				{#if lastDay && !past}
					<EmptyState variant="end" title="That is the last Sunday in the rota copy." />
				{/if}
			</section>
		{/key}
	{/if}
</div>

<Sheet bind:open={picking} title="Whose Sundays?" size="tall">
	<Field
		label="Find a person"
		id="rdl-find"
		type="search"
		hideLabel
		placeholder="Find a person"
		bind:value={query}
	/>
	<ul class="ui-list pick">
		{#each found as p (p.name)}
			<ListRow
				title={p.mine ? `${p.name} (you)` : p.name}
				size="dense"
				href={hrefFor({ view: 'person', who: p.name, date: null })}
				selected={person?.name === p.name}
				onclick={() => (picking = false)}
			>
				{#snippet leading()}<Avatar name={p.name} size={32} />{/snippet}
			</ListRow>
		{:else}
			<EmptyState variant="line" title="Nobody on the rota by that name." />
		{/each}
	</ul>
</Sheet>

<style>
	.rdl {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}

	/* Your next Sundays: a plain card, the job colour in each date tile (2026-12-03 layout pass:
	   no tinted panel, the date said once by the tile). */
	.next {
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.ntitle,
	.yh,
	.gh {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.nrow,
	.arow {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-phone);
		padding: var(--s-2) 0;
		color: inherit;
		text-decoration: none;
	}
	.nrow:focus-visible,
	.more:focus-visible,
	.sd:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	.atext {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.awords {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.ameta {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.more {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--acc);
	}

	/* The strip: one chip a Sunday, month word over the first of each month. */
	.strip {
		/* Positioned, so the hidden words in each chip are clipped with it, not laid out on the page. */
		position: relative;
		display: flex;
		gap: var(--s-1h);
		min-width: 0;
		overflow-x: auto;
		padding: var(--s-1);
		margin: calc(var(--s-1) * -1);
		scrollbar-width: none;
		overscroll-behavior-x: contain;
		/* Sideways scroll stays inside the strip; chips settle on an edge, never half a gap. */
		scroll-snap-type: x proximity;
		scroll-padding-inline: var(--s-2);
	}
	.strip::-webkit-scrollbar {
		display: none;
	}
	.sd {
		flex: none;
		display: grid;
		grid-template-rows: auto auto auto auto;
		justify-items: center;
		align-content: end;
		scroll-snap-align: start;
		/* One width for every chip, so "Special" or "You" never makes a neighbour wider. */
		width: 4.25rem; /* raw-ok: a fixed chip width keeps the strip even */
		padding: var(--s-1) var(--s-2) var(--s-1h);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--ring);
		color: var(--ink);
		text-decoration: none;
		line-height: var(--lh-head);
		transition:
			background-color var(--dur-swap) var(--press),
			color var(--dur-swap) var(--press);
	}
	.sd.mstart:not(:first-child) {
		margin-left: var(--s-2);
	}
	.mo,
	.wd,
	.tag {
		min-height: 1.2em;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.mo {
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	.dn {
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
	}
	.tag {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--acc);
	}
	.sd.on {
		background: var(--btn);
		box-shadow: none;
		color: var(--btnink);
	}
	.sd.on .mo,
	.sd.on .wd,
	.sd.on .tag {
		color: inherit;
	}
	.whose {
		display: flex;
		justify-content: flex-start;
	}

	/* The picked Sunday. */
	.day {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.dline {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-2);
	}
	.nobtn {
		width: var(--tap);
	}
	.dtitle,
	.ptitle {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		text-align: center;
	}
	.ptitle {
		text-align: left;
	}
	.dmeta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
	}
	.note {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.you {
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--youbg);
		box-shadow: var(--ring);
	}
	.jrow {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--row-phone);
	}
	.jrow :global(.jc) {
		flex: 0 1 auto;
		min-width: 0;
	}
	.trail {
		display: flex;
		justify-content: flex-end;
		flex: 1 1 0;
		min-width: 0;
	}
	.trail :global(.pl) {
		flex: 0 1 auto;
	}
	.svc,
	.quiet {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.quiet {
		font-weight: var(--w-semi);
	}
	.plainjob {
		font-weight: var(--w-semi);
	}
	.foot {
		border-top: 1px solid var(--ln);
	}

	/* One person's agenda. */
	.phead {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.gap {
		padding: var(--s-2) 0;
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.pick {
		margin-top: var(--s-3);
	}
	@media (prefers-reduced-motion: reduce) {
		.sd {
			transition: none;
		}
	}
</style>
