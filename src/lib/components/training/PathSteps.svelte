<script lang="ts">
	// A job's learning path as a numbered list: big step numbers, done steps ticked and quiet,
	// the next step lifted. Used on /my/learn, the people profiles and the path editor's preview.
	// What can be done to a step (tick, sign off, take back) comes in through `action`.
	import type { Snippet } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { STEP_INFO, type PathStep } from '#lib/training-paths.js';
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
		action?: Snippet<[Step]>;
	} = $props();

	const fmt = (iso: string) =>
		new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric'
		});
	const doneWords = (s: Step) => {
		const m = s.mark!;
		if (STEP_INFO[s.kind].who === 'auto') return 'Course passed';
		if (STEP_INFO[s.kind].who === 'self') return `Done ${fmt(m.doneAt)}`;
		return `Signed off by ${m.doneBy} for ${m.sunday ? fmt(m.sunday) : fmt(m.doneAt)}`;
	};
</script>

{#snippet xpChip(s: Step)}
	{#if xp && stepPoints(s.kind)}
		<span class="xpchip" class:signed={STEP_INFO[s.kind].who === 'coordinator'}>
			<Icon name="bolt" size={12} stroke={2.6} />{s.mark ? '' : '+'}{stepPoints(s.kind)} XP
		</span>
	{/if}
{/snippet}

{#snippet detail(s: Step)}
	{#if s.kind === 'guide' && s.ref}
		<a class="ref" href={`/wiki/${s.ref}`}>Open the guide: {guideTitle(s.ref)}</a>
	{:else if s.kind === 'course' && s.ref}
		<a class="ref" href={`/my/learn/c/${s.ref}`}>Open the course: {courseTitle(s.ref)}</a>
	{:else if s.kind === 'video' && s.ref}
		<a class="ref" href={s.ref} target="_blank" rel="noopener noreferrer">
			Watch the video (opens in a new tab)
		</a>
	{/if}
	{#if s.mark}
		<p class="when">
			{doneWords(s)}{#if s.mark.note}. {s.mark.note}{/if}
		</p>
	{:else}
		<p class="hint">{STEP_INFO[s.kind].hint}</p>
	{/if}
	{#if action}<div class="act">{@render action(s)}</div>{/if}
{/snippet}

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
								{STEP_INFO[s.kind].label}{#if s.id === nextId}<span class="up-next">
										Next
									</span>{/if}{#if s.mark}<span class="isdone">Done</span>{/if}{@render xpChip(s)}
							</span>
							<span class="title">{s.title}</span>
						</span>
						<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
					</summary>
					<div class="more">{@render detail(s)}</div>
				</details>
			{:else}
				<div class="body">
					<p class="kind">
						{STEP_INFO[s.kind].label}{#if s.id === nextId}<span class="up-next">
								Next
							</span>{/if}{@render xpChip(s)}
					</p>
					<h3 class="title">{s.title}</h3>
					{@render detail(s)}
				</div>
			{/if}
		</li>
	{/each}
</ol>

<style>
	.xpchip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-h);
		margin-left: var(--s-2);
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
		gap: var(--s-2);
		align-items: center;
		flex-wrap: wrap;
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
		margin-top: var(--s-3);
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
