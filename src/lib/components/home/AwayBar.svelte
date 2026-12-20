<script lang="ts">
	// The bar under the month while days are picked (docs/REFERENCE.md "Away dates on My Schedule"): what
	// they are already on those days, a stretch, a reason if wanted, and the one button that saves.
	// It stays in view above the phone bar and the music (`--above-bar`).
	import { Button, Field } from '#lib/components/ui/index.js';
	import { REASON_MAX, type DayPlan } from '#lib/away-days.js';
	import type { AwayPicks } from '#lib/home/away-picks.svelte.js';
	import { expand } from '#lib/motion.js';
	import { dayDate, longDate } from '#lib/team.js';

	let {
		picks,
		plans,
		busy,
		onsave,
		onclear,
		cantHere,
		oncant
	}: {
		picks: AwayPicks;
		plans: ReadonlyMap<string, DayPlan>;
		busy: boolean;
		onsave: () => void;
		onclear: () => void;
		/** Whether the page can open the leaders' form for this row; its own page otherwise. */
		cantHere?: (rowId: string) => boolean;
		oncant?: (rowId: string) => void;
	} = $props();

	const uid = $props.id();
	const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
	const looking = $derived(picks.look ? plans.get(picks.look) : undefined);
	/** Only the days that will really be marked: a job inside a stretch stays a job. */
	const marking = $derived([...picks.add].filter((d) => !picks.held(d)).length);
	const words = $derived(
		(picks.add.size && picks.back.size) || (picks.add.size && !marking)
			? 'Save these days'
			: picks.back.size
				? `Take back ${days(picks.back.size)}`
				: `Mark ${days(marking)} away`
	);
</script>

{#snippet onThat(date: string, plan: DayPlan)}
	{#if plan.rowId}
		{@const id = plan.rowId}
		{#if oncant && cantHere?.(id)}
			<button type="button" class="act" onclick={() => oncant(id)}>
				I can't make it<span class="visually-hidden"> on {longDate(date)}</span>
			</button>
		{:else}
			<a class="act" href="/my/cant-make-it?id={encodeURIComponent(id)}">
				I can't make it<span class="visually-hidden"> on {longDate(date)}</span>
			</a>
		{/if}
	{/if}
	<a class="act" href={plan.href}>Open<span class="visually-hidden"> {longDate(date)}</span></a>
{/snippet}

<div class="bar" role="group" aria-label="The days you picked" transition:expand>
	{#if looking}
		<p class="line"><b>{dayDate(picks.look)}</b> {looking.words}</p>
		<p class="soft">
			You have a job that day, so it can't just be marked away. "I can't make it" tells the leaders,
			who find cover.
		</p>
		<div class="acts">{@render onThat(picks.look, looking)}</div>
	{/if}
	{#if picks.count}
		{#if picks.clashes.length}
			<p class="line">
				You are already on {picks.clashes.length === 1
					? 'one of these days'
					: 'some of these days'}. Marking it away does not take you off.
			</p>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex (a list that scrolls must be reachable) -->
			<ul class="clash" tabindex="0" aria-label="Already on">
				{#each picks.clashes as c (c.date)}
					<li>
						<span><b>{dayDate(c.date)}</b> {c.plan.words}</span>
						<span class="acts">{@render onThat(c.date, c.plan)}</span>
					</li>
				{/each}
			</ul>
		{/if}
		{#if picks.stretching}
			<p class="line">Now press the last day. Every day between is picked.</p>
		{/if}
		{#if picks.add.size && picks.reasonOpen}
			<Field
				label="Reason (optional)"
				id="away-why-{uid}"
				name="reason"
				maxlength={REASON_MAX}
				hint={picks.leadersSee
					? 'You and your leaders see this. Nobody else on the team does.'
					: 'Only you see this. The leaders see the days, not why.'}
				bind:value={picks.reason}
			/>
		{/if}
		{#if picks.add.size}
			<div class="acts">
				{#if picks.anchor}
					<button
						type="button"
						class="act"
						aria-pressed={picks.stretching}
						onclick={() => (picks.stretching = !picks.stretching)}
					>
						{picks.stretching ? 'Just single days' : 'Through to a later day'}
					</button>
				{/if}
				{#if !picks.reasonOpen}
					<button type="button" class="act" onclick={() => picks.openReason()}>
						Add a reason
					</button>
				{/if}
			</div>
		{/if}
		<div class="go">
			<Button variant="quiet" disabled={busy} onclick={onclear}>Clear</Button>
			<Button {busy} busyLabel="Saving" onclick={onsave}>{words}</Button>
		</div>
	{/if}
</div>

<style>
	.bar {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--e-2);
	}
	.line,
	.soft {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink);
	}
	.soft {
		color: var(--ink2);
	}
	.clash {
		list-style: none;
		margin: 0;
		padding: 0;
		max-height: 9rem; /* raw-ok: about three days before it scrolls inside the bar */
		overflow-y: auto;
		font-size: var(--t-sm);
	}
	.clash li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		column-gap: var(--s-3);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		column-gap: var(--s-4);
	}
	.act {
		all: unset;
		box-sizing: border-box;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-size: var(--t-sm);
		color: var(--acc);
		white-space: nowrap;
		border-radius: var(--r-xs);
	}
	.act:hover {
		text-decoration: underline;
	}
	.act:focus-visible,
	.clash:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.go {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--s-2);
		white-space: nowrap;
	}
</style>
