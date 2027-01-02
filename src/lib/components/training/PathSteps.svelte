<script lang="ts">
	// A job's learning path as a numbered list: big step numbers, done steps ticked and quiet,
	// the next step lifted. Used on /my/learn, the people profiles and the path editor's preview.
	// What can be done to a step (tick, sign off, take back) comes in through `action`.
	import type { Snippet } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import {
		STEP_INFO,
		leaderStepHint,
		stepDoor,
		type LeaderWords,
		type PathStep,
		type StepDoor
	} from '#lib/training-paths.js';
	import { stepPoints } from '#lib/xp.js';

	type Mark = { doneAt: string; doneBy: string; sunday: string | null; note?: string } | null;
	type Step = PathStep & { mark?: Mark };

	let {
		steps,
		nextId = null,
		tone = 'sound',
		guideTitle = (slug: string) => slug,
		courseTitle = (slug: string) => slug,
		interactive = false,
		xp = false,
		opened = $bindable({}),
		leaders,
		told = false,
		asks = false,
		key = false,
		door,
		action
	}: {
		steps: Step[];
		nextId?: string | null;
		tone?: string;
		guideTitle?: (slug: string) => string;
		courseTitle?: (slug: string) => string;
		/**
		 * Each step folds to its title and opens to what it needs (a native details, so it works
		 * without scripts). The next step starts open; `opened` (step id to open) is shared with
		 * the track above the list, which opens a step and scrolls to it.
		 */
		interactive?: boolean;
		/** Show the XP each step gives (the volunteer own path only). */
		xp?: boolean;
		opened?: Record<string, boolean>;
		/**
		 * The leaders who sign Sunday steps off (`leaderWords`). With it, a Sunday step not done yet
		 * says who signs it and when, in one grey sentence; without it the older hint stays
		 * (leaders' own pages).
		 */
		leaders?: LeaderWords;
		/**
		 * The leaders' queue already lists this person for the next Sunday step (the page works it
		 * out with `waitingForSignOff`): only then may that step say they "have been told".
		 */
		told?: boolean;
		/** The next step is a leader's and the page's `action` holds its "Who can" line (ui/WhoCan). */
		asks?: boolean;
		/** A one-line key under the track: which steps you tick and which a leader signs off. */
		key?: boolean;
		/** Where a step with nothing linked goes (a job's guides, the Sunday they are on it). */
		door?: (s: Step) => StepDoor | null;
		action?: Snippet<[Step]>;
	} = $props();

	const fmt = (iso: string) =>
		new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric'
		});
	// A Sunday step is "ready" when every step before it is done AND the leaders already see it
	// waiting; otherwise it keeps the plain sentence, so the page never claims more than is true.
	const ready = (i: number) => told && steps.slice(0, i).every((x) => !!x.mark);
	const hintFor = (s: Step, i: number) => {
		if (interactive && s.kind === 'course' && !s.ref) return 'This course is not open yet.';
		if (!leaders || STEP_INFO[s.kind].who !== 'coordinator') return STEP_INFO[s.kind].hint;
		return asks && s.id === nextId ? '' : leaderStepHint(leaders, ready(i));
	};
	// Every step opens the thing it names: what a leader linked, else what the page knows.
	const doorOf = (s: Step) => stepDoor(s) ?? door?.(s) ?? null;
	/** The linked thing's own name, when the step's title does not say it. */
	const nameOf = (s: Step) =>
		!s.ref
			? ''
			: s.kind === 'guide'
				? guideTitle(s.ref)
				: s.kind === 'course'
					? courseTitle(s.ref)
					: '';
	const hasWho = (who: 'self' | 'coordinator') => steps.some((s) => STEP_INFO[s.kind].who === who);
	const doneWords = (s: Step) => {
		const m = s.mark!;
		if (STEP_INFO[s.kind].who === 'auto') return 'Course passed';
		if (STEP_INFO[s.kind].who === 'self') return `Done ${fmt(m.doneAt)}`;
		return `Signed off by ${m.doneBy} for ${m.sunday ? fmt(m.sunday) : fmt(m.doneAt)}`;
	};
</script>

{#snippet whoGlyph(who: 'self' | 'auto' | 'coordinator')}
	{#if who === 'self'}
		<span class="who self" aria-hidden="true">
			<span class="ringed"><Icon name="check" size={12} stroke={3} /></span>
		</span>
	{:else if who === 'coordinator'}
		<span class="who" aria-hidden="true"><Icon name="user" size={16} stroke={2.2} /></span>
	{/if}
{/snippet}

{#snippet xpChip(s: Step)}
	{#if xp && stepPoints(s.kind)}
		<span class="xpchip" class:signed={STEP_INFO[s.kind].who === 'coordinator'}>
			<Icon name="bolt" size={12} stroke={2.6} />{s.mark ? '' : '+'}{stepPoints(s.kind)} XP
		</span>
	{/if}
{/snippet}

{#snippet detail(s: Step, i: number)}
	{@const d = doorOf(s)}
	{@const name = nameOf(s)}
	<!-- On the reader's own path the next step's door is the one solid button; the rest are links. -->
	{@const lead = interactive && s.id === nextId}
	{#if d && !lead}
		<a
			class="ref"
			href={d.href}
			target={d.out ? '_blank' : undefined}
			rel={d.out ? 'noopener noreferrer' : undefined}
		>
			{#if d.out}<span class="out" aria-hidden="true">
					<Icon name="external" size={16} stroke={2.2} />
				</span>{/if}
			{d.label}{name ? `: ${name}` : ''}
			{#if d.out}<span class="visually-hidden">(opens in a new tab)</span>{/if}
		</a>
	{/if}
	{#if s.mark}
		<p class="when">
			{doneWords(s)}{#if s.mark.note}. {s.mark.note}{/if}
		</p>
	{:else}
		<p class="hint">
			{#if lead && name}<b class="name">{name}</b>{/if}
			{#if d?.note}{d.note}{/if}
			{hintFor(s, i)}
		</p>
	{/if}
	{#if (lead && d) || action}
		<div class="act">
			{#if lead && d}
				<Button
					href={d.href}
					icon={d.out ? 'external' : undefined}
					iconEnd={d.out ? undefined : 'arrow-right'}
				>
					{d.label}{#if d.out}<span class="visually-hidden"> (opens in a new tab)</span>{/if}
				</Button>
			{/if}
			{#if action}{@render action(s)}{/if}
		</div>
	{/if}
{/snippet}

{#if key && (hasWho('self') || hasWho('coordinator'))}
	<p class="key">
		{#if hasWho('self')}<span class="key-i">{@render whoGlyph('self')}You tick these</span>{/if}
		{#if hasWho('coordinator')}<span class="key-i">
				{@render whoGlyph('coordinator')}A leader signs these off
			</span>{/if}
	</p>
{/if}

<ol
	class="path"
	style:--job={`var(--${tone})`}
	style:--jobbg={`var(--${tone}bg)`}
	style:--jobsolid={`var(--${tone}solid)`}
	data-tour="path-steps"
>
	{#each steps as s, i (s.id)}
		<li class="step" class:done={!!s.mark} class:next={s.id === nextId} id="step-{s.id}">
			<span class="num" aria-hidden="true">
				{#if s.mark}<Icon name="check" size={22} />{:else}{i + 1}{/if}
			</span>
			{#if interactive}
				<details
					class="body fold"
					open={opened[s.id] ?? s.id === nextId}
					ontoggle={(e) => (opened[s.id] = e.currentTarget.open)}
				>
					<summary>
						<span class="sum">
							<span class="kind">
								<span class="what">
									{@render whoGlyph(STEP_INFO[s.kind].who)}{STEP_INFO[s.kind].label}
								</span>{#if s.id === nextId}<span class="up-next">
										Next
									</span>{/if}{#if s.mark}<span class="isdone">Done</span>{/if}{@render xpChip(s)}
							</span>
							<span class="title">{s.title}</span>
						</span>
						<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
					</summary>
					<div class="more">{@render detail(s, i)}</div>
				</details>
			{:else}
				<div class="body">
					<p class="kind">
						<span class="what">
							{@render whoGlyph(STEP_INFO[s.kind].who)}{STEP_INFO[s.kind].label}
						</span>{#if s.id === nextId}<span class="up-next"> Next </span>{/if}{@render xpChip(s)}
					</p>
					<h3 class="title">{s.title}</h3>
					{@render detail(s, i)}
				</div>
			{/if}
		</li>
	{/each}
</ol>

<style>
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-4);
		margin: 0 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.key-i {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
	}
	.who {
		display: inline-flex;
		flex: none;
		color: var(--ink2);
	}
	/* A tick in a ring: the steps you tick yourself. */
	.ringed {
		display: inline-grid;
		place-items: center;
		inline-size: var(--s-4);
		block-size: var(--s-4);
		border-radius: var(--r-pill);
		box-shadow: inset 0 0 0 var(--ring-w-2) currentColor;
	}
	.out {
		display: inline-flex;
		margin-inline-end: var(--s-1);
	}
	.xpchip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-h);
		padding: 1px var(--s-2);
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--game-sky) 14%, var(--sf));
		color: var(--game-sky);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.xpchip.signed {
		background: color-mix(in srgb, var(--game-iris) 14%, var(--sf));
		color: var(--game-iris);
	}
	.path {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	/* A trail: a short line joins one step to the next, filled once the step is done. Only the
	   next step is lit (the job's colour, solid); done steps are ticked, the rest are quiet. */
	.step {
		position: relative;
		display: grid;
		grid-template-columns: 56px 1fr;
		gap: var(--s-4);
		padding: var(--s-4);
		border-radius: var(--r-lg);
		border: 1px solid var(--ln);
		background: var(--card);
		transition:
			background-color var(--dur-2) var(--ease-out),
			border-color var(--dur-2) var(--ease-out);
	}
	.step:not(:last-child)::after {
		content: '';
		position: absolute;
		top: 100%;
		left: calc(var(--s-4) + 27px); /* raw-ok: puts the line through the middle of the step dot */
		width: 3px;
		height: var(--s-3);
		background: var(--ln2);
	}
	.step.done:not(:last-child)::after {
		background: var(--ok);
	}
	.step.next {
		border-color: var(--job);
		box-shadow: inset 4px 0 0 var(--job);
	}
	.step.done {
		background: var(--sf2);
	}
	.num {
		width: 56px;
		height: 56px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		color: var(--ink2);
		background: var(--sf2);
		font-variant-numeric: tabular-nums;
	}
	.next .num {
		color: var(--sf);
		background: var(--jobsolid);
	}
	.done .num {
		color: var(--ok);
		background: var(--okbg);
	}
	.body {
		min-width: 0;
	}
	.kind {
		margin: 0;
		font-size: var(--t-base);
		color: var(--ink2);
		display: flex;
		gap: var(--s-h) var(--s-2);
		align-items: center;
		flex-wrap: wrap;
	}
	/* The glyph stays with its words: on a phone it never sits on a line of its own. */
	.what {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.up-next {
		font-weight: var(--w-bold);
		color: var(--job);
	}
	.title {
		margin: var(--s-h) 0 var(--s-1h);
		font-size: var(--t-lg);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.done .title {
		color: var(--ink2);
	}
	.ref {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-size: var(--t-md);
		overflow-wrap: anywhere;
	}
	.when,
	.hint {
		margin: var(--s-1) 0 0;
		font-size: var(--t-base);
		color: var(--ink2);
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-3);
	}
	.act:empty {
		display: none;
	}
	.name {
		display: block;
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	/* Interactive: each step folds to its title (a details), opens to what it needs. */
	.fold > summary {
		list-style: none;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--tap);
		cursor: pointer;
		border-radius: var(--r-sm);
	}
	.fold > summary::-webkit-details-marker {
		display: none;
	}
	.fold > summary:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.sum {
		display: grid;
		min-width: 0;
	}
	.sum .title {
		display: block;
		margin: var(--s-h) 0 0;
		font-weight: var(--w-bold);
	}
	.isdone {
		font-weight: var(--w-semi);
		color: var(--ok);
	}
	.chev {
		display: inline-flex;
		color: var(--ink2);
		transform: rotate(90deg);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.fold[open] > summary .chev {
		transform: rotate(-90deg);
	}
	.more {
		padding-top: var(--s-2);
	}
	@media (max-width: 479.98px) {
		.step {
			grid-template-columns: 44px 1fr;
			gap: var(--s-3);
		}
		.num {
			width: 44px;
			height: 44px;
			font-size: var(--t-lg);
		}
		.step:not(:last-child)::after {
			left: calc(var(--s-4) + 21px); /* raw-ok: puts the line through the middle of the step dot */
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.step,
		.chev {
			transition: none;
		}
	}
</style>
