<script lang="ts">
	// The full rota by person as one grid: a row per person, a column per service day (months
	// over the dates), and in each cell what that person does that day as small chips in the
	// job's colour with the job's word (T and C name the service; a legend says so, and screen
	// readers hear the full words). Standby and learning are quiet outlined chips. The first
	// column stays put while the dates scroll sideways in their own box (right edge fades,
	// "More columns" from 720px). Read only. Each name has its avatar and, with `profiles`
	// (team.directory), opens the person's profile. docs/DESIGN.md "Services by person".
	import { serviceName } from '#lib/catalog.js';
	import { orderedServiceIds } from '#lib/service-sort.js';
	import Icon from '#lib/components/Icon.svelte';
	import { MoreColumns, PersonLink, StatusMark } from '#lib/components/ui/index.js';
	import { edgeFade } from '#lib/edge-fade.js';
	import { sem } from '#lib/semantics.js';
	import { plural } from '#lib/format.js';
	import type { RotaMonth, RotaPart, RotaPerson } from '#lib/full-rota.js';

	let {
		months,
		people,
		profiles = false,
		dateHref,
		past = false,
		who = null
	}: {
		months: RotaMonth[];
		people: RotaPerson[];
		profiles?: boolean;
		/** A day's service page (`/my/schedule/<date>`): the date heads link to it. */
		dateHref?: (date: string) => string;
		/** Days gone by, newest first: no "Next" on the first column. */
		past?: boolean;
		/** A person to bring into view and ring (`?who=`), or null. */
		who?: string | null;
	} = $props();

	let box: HTMLElement | undefined = $state();
	// `?who=`: that person's row comes into view inside the page, once it is drawn.
	$effect(() => {
		if (!who || !box) return;
		box
			.querySelector<HTMLElement>('tr.asked')
			?.scrollIntoView({ block: 'center', behavior: 'auto' });
	});

	const days = $derived(months.flatMap((m) => m.days));
	const monthWords = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
	const yearWords = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'UTC' });
	const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
	const weekday = (iso: string) =>
		at(iso).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
	const dayNum = (iso: string) => at(iso).getUTCDate();
	const longWords = (iso: string) =>
		at(iso).toLocaleDateString('en-US', {
			weekday: 'long',
			month: 'long',
			day: 'numeric',
			timeZone: 'UTC'
		});
	const thisYear = $derived(days[0]?.date.slice(0, 4) ?? '');
	const monthLabel = (key: string) => {
		const d = at(`${key}-01`);
		return key.slice(0, 4) === thisYear
			? monthWords.format(d)
			: `${monthWords.format(d)} ${yearWords.format(d)}`;
	};

	// Each person's days by service id, so a row is a lookup per column.
	const byPerson = $derived(
		new Map(people.map((p) => [p.name, new Map(p.days.map((d) => [d.id, d.parts]))]))
	);

	const JOB_TONES = ['sound', 'pp', 'stream', 'cam', 'photo', 'video'];
	const SHORT: Record<string, string> = { ProPresenter: 'PP' };
	const isJob = (p: RotaPart) => JOB_TONES.includes(p.tone);
	// The running services, and any other one these days name.
	const marked = $derived([
		...new Set([
			...orderedServiceIds(),
			...people.flatMap((p) => p.days.flatMap((d) => d.parts.map((x) => x.service))).filter(Boolean)
		])
	]);
	// The first letter of the service's name today, two letters where two names share it.
	const svcLetter = (s: string) => {
		if (!marked.includes(s)) return '';
		const name = serviceName(s);
		const first = name.charAt(0).toUpperCase();
		const shared = marked.some((o) => o !== s && serviceName(o).charAt(0).toUpperCase() === first);
		return shared ? first + name.charAt(1) : first;
	};

	// Only the jobs that appear get a legend chip.
	const legendJobs = $derived(
		JOB_TONES.filter((t) =>
			people.some((p) => p.days.some((d) => d.parts.some((x) => x.tone === t)))
		)
	);
	const hasStandby = $derived(
		people.some((p) => p.days.some((d) => d.parts.some((x) => x.tone === 'standby')))
	);
	const hasLearning = $derived(
		people.some((p) => p.days.some((d) => d.parts.some((x) => x.tone === 'learning')))
	);
</script>

<div class="rg">
	<div class="legend" aria-label="What the chips mean" role="group">
		{#each legendJobs as t (t)}
			<span class="chip" style:--jc="var(--{t}solid)" style:--ji="var(--{t})">
				<span class="gl" aria-hidden="true"><Icon name={sem(`job-${t}`).icon} size={14} /></span>
				{sem(`job-${t}`).label}
			</span>
		{/each}
		{#if hasStandby}<span class="chip quiet standby">Standby</span>{/if}
		{#if hasLearning}
			<span class="chip quiet learning">
				<span class="gl" aria-hidden="true"><Icon name="book" size={14} /></span>Learning
			</span>
		{/if}
		<span class="key">
			{#each marked as s, i (s)}
				{#if i}{' '}{/if}<b>{svcLetter(s)}</b>
				{serviceName(s)}
			{/each}
		</span>
	</div>

	<div class="wrap">
		<!-- A sideways scroller takes focus so arrow keys can scroll it (WCAG 2.1.1). -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div
			class="box"
			bind:this={box}
			use:edgeFade={{ left: false }}
			tabindex="0"
			role="region"
			aria-label="Everyone's Sundays, scrolls sideways"
		>
			<table>
				<caption class="visually-hidden">
					Who is on each service from now on, a row per person
				</caption>
				<thead>
					<tr class="months">
						<td class="corner"></td>
						{#each months as m (m.key)}
							<th scope="colgroup" colspan={m.days.length}>
								<span class="mlabel">{monthLabel(m.key)}</span>
							</th>
						{/each}
					</tr>
					<tr class="dates">
						<th scope="col" class="corner name">Person</th>
						{#each days as d, i (d.id)}
							<th
								scope="col"
								class="day"
								class:special={d.special}
								class:next={i === 0 && !past}
								class:mstart={i > 0 && days[i - 1].date.slice(0, 7) !== d.date.slice(0, 7)}
								title={[longWords(d.date), d.note, d.changed && 'Changed']
									.filter(Boolean)
									.join(', ')}
							>
								{#snippet head()}
									<span class="wd" aria-hidden="true">
										{i === 0 && !past ? 'Next' : weekday(d.date)}
									</span>
									<span class="dn" aria-hidden="true">{dayNum(d.date)}</span>
								{/snippet}
								{#if dateHref}
									<a class="dlink" href={dateHref(d.date)}>
										{@render head()}<span class="visually-hidden">{longWords(d.date)}</span>
									</a>
								{:else}
									{@render head()}
								{/if}
								{#if d.special}<span class="sp" aria-hidden="true">{d.note || 'Special'}</span>{/if}
								{#if d.changed}<span class="sp" aria-hidden="true">Changed</span>{/if}
								<span class="visually-hidden">
									{dateHref ? '' : longWords(d.date)}{d.note ? `, ${d.note}` : ''}{d.changed
										? ', changed'
										: ''}
								</span>
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each people as p (p.name)}
						{@const mine = byPerson.get(p.name)}
						<tr class:me={p.mine} class:asked={p.name === who}>
							<th scope="row" class="name">
								<span class="who">
									<PersonLink
										name={p.name}
										size={24}
										href={profiles
											? p.mine
												? '/my/details#profile'
												: `/my/team/people?who=${encodeURIComponent(p.name)}`
											: undefined}
									/>
									{#if p.mine}<StatusMark tone="neutral">You</StatusMark>{/if}
								</span>
								<span class="ct">{plural(p.days.length, 'service')}</span>
							</th>
							{#each days as d, i (d.id)}
								{@const parts = mine?.get(d.id)}
								<td class:mstart={i > 0 && days[i - 1].date.slice(0, 7) !== d.date.slice(0, 7)}>
									{#if parts}
										<span class="stack">
											{#each parts as x, k (k)}
												{#if isJob(x)}
													<span
														class="chip"
														style:--jc="var(--{x.tone}solid)"
														style:--ji="var(--{x.tone})"
													>
														{#if !d.special && svcLetter(x.service)}<b
																class="sv"
																aria-hidden="true"
															>
																{svcLetter(x.service)}
															</b>{/if}
														{#if !d.special}<span class="visually-hidden">
																{serviceName(x.service)}
															</span>{/if}
														{SHORT[x.job] ?? x.job}
														{#if SHORT[x.job]}<span class="visually-hidden">({x.job})</span>{/if}
													</span>
												{:else}
													<span class="chip quiet {x.tone}">
														{#if x.tone === 'learning'}<span class="gl" aria-hidden="true">
																<Icon name="book" size={13} />
															</span>{/if}{x.job}
													</span>
												{/if}
											{/each}
										</span>
									{:else}
										<span class="visually-hidden">Not on</span>
									{/if}
								</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<MoreColumns {box} top={0} />
	</div>
</div>

<style>
	.rg {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}

	/* Legend: one wrapping line of the chips used, then the T and C key. */
	.legend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.key {
		margin-left: var(--s-2);
		color: var(--ink3);
	}
	.key b {
		display: inline-grid;
		place-items: center;
		min-width: 1.25rem;
		height: 1.25rem;
		margin-left: var(--s-2);
		border-radius: var(--r-xs);
		background: var(--sf2);
		color: var(--ink);
		font-weight: var(--w-bold);
	}
	.key b:first-child {
		margin-left: 0;
	}

	.wrap {
		position: relative;
		min-width: 0;
	}
	.box {
		overflow-x: auto;
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		overscroll-behavior-x: contain;
	}
	.box:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	table {
		border-collapse: separate;
		border-spacing: 0;
		min-width: 100%;
	}

	/* Months over the dates. */
	.months th,
	.months td {
		padding: var(--s-2) var(--s-3) 0;
		text-align: left;
		background: var(--sf);
	}
	.mlabel {
		position: sticky;
		left: calc(var(--name-w) + var(--s-3));
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink2);
	}
	.months th + th {
		border-left: 1px solid var(--ln);
	}

	/* Date heads: weekday small, day number large, a special day's note under it. */
	/* Every date column the same width, numbers on one line; a note hangs below its number. */
	.day {
		width: 6.75rem;
		min-width: 6.75rem;
		max-width: 6.75rem;
		padding: var(--s-1) var(--s-2) var(--s-2);
		vertical-align: top;
		text-align: left;
		font-weight: var(--w-regular);
		border-bottom: 1px solid var(--ln);
	}
	.wd {
		display: block;
		font-size: var(--t-xs);
		color: var(--ink3);
	}
	.dn {
		display: block;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
		color: var(--ink);
	}
	.dlink {
		display: block;
		color: inherit;
		text-decoration: none;
		border-radius: var(--r-xs);
	}
	.dlink:hover .dn {
		text-decoration: underline;
	}
	.sp {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		margin-top: var(--s-h);
		font-size: var(--t-xs);
		line-height: var(--lh-head);
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.day.next .wd {
		color: var(--acc);
		font-weight: var(--w-bold);
	}
	.mstart {
		border-left: 1px solid var(--ln);
	}

	/* The sticky first column. */
	.name {
		--pad: var(--s-3);
		position: sticky;
		left: 0;
		z-index: 2;
		width: var(--name-w);
		min-width: var(--name-w);
		max-width: var(--name-w);
		padding: var(--s-2) var(--pad);
		text-align: left;
		background: var(--sf);
		border-right: 1px solid var(--ln);
		box-shadow: 6px 0 8px -8px rgb(0 0 0 / 0.35); /* raw-ok: edge shadow of the frozen name column */
	}
	.rg {
		--name-w: 9.5rem;
	}
	thead .name {
		vertical-align: bottom;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--ink3);
		border-bottom: 1px solid var(--ln);
	}
	.corner {
		position: sticky;
		left: 0;
		z-index: 2;
		background: var(--sf);
		border-right: 1px solid var(--ln);
	}
	/* Name, then "You" beside it, or under it when the column is narrow (phones). */
	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-h) var(--s-2);
		min-width: 0;
	}
	/* The name inside PersonLink (it already shortens a long one) reads as the row's heading. */
	.who :global(.nm) {
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.ct {
		display: block;
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}

	/* Body rows: 48px at least, hairlines between, a hover tint across the row. */
	tbody th,
	tbody td {
		height: 48px;
		border-bottom: 1px solid var(--ln);
		transition: background-color var(--dur-1) ease;
	}
	tbody tr:last-child th,
	tbody tr:last-child td {
		border-bottom: 0;
	}
	tbody td {
		padding: var(--s-1) var(--s-2);
		vertical-align: middle;
	}
	tbody tr:hover td,
	tbody tr:hover th {
		background: var(--sf2);
	}
	tr.me th,
	tr.me td {
		background: var(--accbg);
	}
	tr.me th {
		box-shadow: /* raw-ok: edge shadow of the frozen name column */
			inset 3px 0 0 var(--acc),
			6px 0 8px -8px rgb(0 0 0 / 0.35);
	}
	/* The person a link asked for (`?who=`): a ring on their name. */
	tr.asked th {
		box-shadow: var(--ring-acc);
	}

	.stack {
		display: grid;
		gap: var(--s-1);
		justify-items: start;
	}

	/* A chip: the job's colour as a left bar and a tint, its word in ink. */
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: 1.625rem;
		padding: 0 var(--s-2) 0 var(--s-1h);
		border-left: 3px solid var(--jc, var(--ctl));
		border-radius: var(--r-xs);
		background: color-mix(in srgb, var(--jc, transparent) 16%, transparent);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		white-space: nowrap;
		color: var(--ink);
	}
	.chip .gl {
		display: inline-flex;
		color: var(--ji, var(--ink3));
	}
	.sv {
		display: inline-grid;
		place-items: center;
		min-width: 1rem;
		height: 1rem;
		border-radius: var(--r-hair);
		background: color-mix(in srgb, var(--jc) 30%, transparent);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.chip.quiet {
		border: 1px dashed var(--ctl);
		background: transparent;
		color: var(--ink2);
		font-weight: var(--w-medium);
		padding-left: var(--s-2);
	}
	.chip.learning {
		border-style: dotted;
	}

	@media (max-width: 639.98px) {
		.rg {
			--name-w: 6.5rem;
		}
		.name {
			--pad: var(--s-2);
		}
		.key {
			margin-left: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		tbody th,
		tbody td {
			transition: none;
		}
	}
	@media print {
		.box {
			overflow: visible;
		}
	}
</style>
