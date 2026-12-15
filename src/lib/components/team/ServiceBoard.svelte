<script lang="ts">
	// One service's board on This Sunday: a header of fixed structure (service and time, room,
	// how many have said "I'll be there") and station tiles, the same tile as the order page's
	// cue grid. A board has ceil(stations / 2) columns, so two stations stack in one column and
	// four sit two by two; every board is two tile rows, and every tile is the same height. Your
	// own tile is outlined and tagged "Yours"; its checklist lives in the page's inspector. A lamp
	// that changes because the rota did glows once. docs/DESIGN.md "Cue grid and station tiles".
	// On the day (Live Sunday): during pre-flight the lamps say Not here, Here and Ready, with a
	// go or no-go line and your own station to tap; a finished service reads as done ("Served",
	// or "Was needed"), never "Not yet".
	import { serviceName, jobName } from '#lib/catalog.js';
	import Icon from '../Icon.svelte';
	import Avatar from '../ui/Avatar.svelte';
	import CueTile from '../ui/CueTile.svelte';
	import SegMeter from '../ui/SegMeter.svelte';
	import Button from '../ui/Button.svelte';
	import { preflightSummary } from '#lib/live-run.js';
	import type { ServiceDay } from '#lib/server/live-board.js';
	import { JOB_ICON, boardColumns, lastSpan } from '#lib/cue-grid.js';
	import { STATION_WORDS, stationState, stationSummary } from '#lib/console.js';
	import type { JobTone } from '#lib/team.js';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { leadGroups } from '#lib/lead-nav.js';
	import { jobWordTeam } from '#lib/rota-teams.js';
	import { isDesk } from '#lib/team-pick.js';

	interface Member {
		role: string;
		tone: JobTone;
		name: string;
		needed: boolean;
		confirmed: boolean;
		you: boolean;
	}

	let {
		title,
		time,
		room,
		kind,
		members,
		lit = [],
		day,
		busy = false,
		onstation,
		docked = false
	}: {
		title: string;
		/** "9:00 am", or empty when a special service's title already carries its time. */
		time: string;
		/** "Middle Sanctuary". */
		room: string;
		/** The service colour token: svcC or svcT. */
		kind: string;
		members: Member[];
		/** Roles whose lamp just changed. */
		lit?: string[];
		/** What the day's clock and the live run say about this service. */
		day?: ServiceDay;
		busy?: boolean;
		/** Your own pre-flight tap. */
		onstation?: (step: 'here' | 'ready' | 'not-ready') => void;
		/** The page's docked bar holds this step under 1024px: the button here is desktop only. */
		docked?: boolean;
	} = $props();

	const done = $derived(day?.phase === 'done');
	const preflight = $derived(day?.phase === 'preflight');
	const check = $derived(
		preflight
			? preflightSummary(
					members
						.filter((m) => !m.needed)
						.map((m) => ({ role: m.role, check: day!.stations[m.role] }))
				)
			: null
	);
	const mine = $derived(preflight ? members.find((m) => m.you) : undefined);
	const myCheck = $derived(mine ? day!.stations[mine.role] : undefined);
	const step = $derived(!myCheck?.here ? 'here' : !myCheck.ready ? 'ready' : 'not-ready');
	const stepWords = {
		here: "I'm here",
		ready: 'Station ready',
		'not-ready': 'Not ready after all'
	};

	function lamp(m: Member): {
		word: string;
		state: 'confirmed' | 'needed' | 'notyet' | 'here' | 'done';
	} {
		if (done)
			return { word: m.needed ? 'Was needed' : 'Served', state: m.needed ? 'notyet' : 'done' };
		if (preflight && !m.needed) {
			const c = day!.stations[m.role];
			if (c?.ready) return { word: 'Ready', state: 'confirmed' };
			if (c?.here) return { word: 'Here', state: 'here' };
			return { word: 'Not here', state: 'notyet' };
		}
		const state = stationState(m);
		return { word: STATION_WORDS[state], state };
	}

	// A leader who may fill an open job gets one step to it from where they read it: their team's
	// Needs you, where every open job has a row (lead-nav.ts). Nobody else sees the link.
	function fillHref(role: string): string | null {
		const team = jobWordTeam(role);
		const roles = page.data.myRoles;
		if (!isDesk(team) || !can(roles, 'rota.edit', team)) return null;
		return leadGroups(roles, team).find((g) => g.key === 'today')?.href ?? null;
	}
	const sum = $derived(stationSummary(members));
	const cols = $derived(boardColumns(members.length));
</script>

<section
	class="sboard"
	style:--svc="var(--{kind})"
	style:--cols={cols}
	style:--span-wide={lastSpan(members.length, cols)}
	style:--span-narrow={lastSpan(members.length, 2)}
	aria-label={[serviceName(title), time, room].filter(Boolean).join(', ')}
>
	<header class="bh" data-tour="station-board">
		<div class="l1">
			<h2>{serviceName(title)}</h2>
			{#if time}<p class="time"><Icon name="clock" size={16} stroke={2.3} />{time}</p>{/if}
		</div>
		<p class="room">{room}</p>
		<div class="gauge">
			{#if done}
				<p class="line"><Icon name="check" size={16} stroke={2.6} />Done</p>
			{:else if check}
				<p class="line" class:go={check.go} aria-live="polite">
					<Icon name={check.go ? 'check' : 'clock'} size={16} stroke={2.6} />{check.words}
				</p>
			{:else if sum.filled > 0}
				<SegMeter thin value={sum.confirmed} max={sum.filled} label="Confirmed" unit="" />
			{/if}
		</div>
	</header>
	<ul class="stations">
		{#each members as m, i (m.role + i)}
			{@const l = lamp(m)}
			{@const c = preflight ? day!.stations[m.role] : undefined}
			{@const own = preflight && m.you && !!onstation}
			<li
				class="cell"
				style:--n={Math.min(i, 8)}
				data-tour={m.you
					? 'your-tile'
					: i === members.findIndex((x) => !x.you)
						? 'station-tile'
						: undefined}
			>
				<CueTile
					as={own ? 'button' : 'div'}
					onclick={own ? () => onstation!(step) : undefined}
					ariaLabel={own
						? `Your station, ${jobName(m.role)}: ${l.word}. Tap: ${stepWords[step]}`
						: undefined}
					color="var(--{m.tone})"
					icon={JOB_ICON[m.tone]}
					label={jobName(m.role)}
					lamp={l.word}
					lampTour={i === 0 ? 'station-lamp' : undefined}
					lampState={l.state}
					tag={m.you ? 'Yours' : undefined}
					tagIcon={m.you ? 'user' : undefined}
					you={m.you}
					lit={lit.includes(m.role)}
				>
					<span class="who">
						<Avatar name={m.name} size={32} open={m.needed} />
						<span class="nm">
							{m.needed ? (done ? 'Nobody' : 'Open') : m.you ? `You (${m.name})` : m.name}
						</span>
					</span>
					{#if c?.steps}
						<span class="steps">{c.ticked} of {c.steps} ticked</span>
					{/if}
				</CueTile>
				{#if m.needed && !done}
					{@const fill = fillHref(m.role)}
					{#if fill}
						<a class="fill" href={fill}>Find someone</a>
					{/if}
				{/if}
			</li>
		{/each}
	</ul>
	{#if mine && onstation}
		<div class="step" class:docked>
			<Button
				size="lg"
				full
				{busy}
				variant={step === 'not-ready' ? 'secondary' : 'primary'}
				icon={step === 'not-ready' ? 'close' : step === 'ready' ? 'check' : 'hand'}
				onclick={() => onstation(step)}
			>
				{stepWords[step]}
			</Button>
		</div>
	{/if}
</section>

<style>
	@media (max-width: 1023.98px) {
		.step.docked {
			display: none;
		}
	}
	.fill {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
	}
	.sboard {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		height: 100%;
		min-width: 0;
		padding: var(--s-3) var(--s-4) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow:
			inset 0 4px 0 var(--svc),
			var(--e-1);
	}
	/* The same three rows on every board, so the tiles start at the same height. */
	.bh {
		display: grid;
		gap: var(--s-h);
		padding-top: var(--s-1);
	}
	.l1 {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0 var(--s-2);
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.time,
	.room {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	/* Tall enough for the confirmed meter (words over a bar), so a board that says only "Done"
	   starts its tiles on the same line as its neighbour. */
	.gauge {
		min-height: 2.75rem;
		padding-top: var(--s-1);
	}
	@container pa (max-width: 40rem) {
		.sboard {
			gap: var(--s-2);
		}
		/* One line: service, time and the confirmed count (the room is in the board's name for a
		   screen reader and in the inspector). A long preflight sentence wraps under. */
		.sboard {
			padding: var(--s-3);
		}
		.bh {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--s-h) var(--s-3);
			padding-top: 0;
		}
		.l1 {
			display: contents;
		}
		.room {
			display: none;
		}
		.gauge {
			flex: 1 1 auto;
			min-width: 0;
			min-height: 0;
			padding-top: 0;
		}
	}
	.line {
		display: flex;
		align-items: center;
		gap: var(--s-1h);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
	}
	.line.go {
		color: var(--ok);
	}
	.steps {
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
		opacity: 0.88;
	}
	.stations {
		flex: 1;
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-2);
		grid-template-columns: repeat(2, minmax(0, 1fr));
		grid-auto-rows: minmax(5.25rem, 1fr);
		align-items: stretch;
	}
	.cell {
		display: flex;
		min-width: 0;
		min-height: 0;
	}
	.cell:last-child {
		grid-column: span var(--span-narrow);
	}
	/* Room for the proportional columns: from the page's own width, not the window's. */
	@container pa (min-width: 40rem) {
		.stations {
			grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
			grid-auto-rows: minmax(7rem, 1fr);
		}
		.cell:last-child {
			grid-column: span var(--span-wide);
		}
	}
	.who {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-width: 0;
		text-align: left;
	}
	.nm {
		min-width: 0;
		overflow-wrap: anywhere;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	@media (prefers-reduced-motion: no-preference) {
		.cell {
			animation: settle var(--dur-3) var(--ease-out) both;
			animation-delay: calc(var(--n, 0) * 40ms);
		}
	}
	@keyframes settle {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
</style>
