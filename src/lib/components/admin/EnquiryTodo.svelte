<script module lang="ts">
	import type { EnquiryTodo as Todo } from '#lib/server/newcomer.js';
	/** What is still to do, in the short words a card and a toast use: ["day", "buddy"]. */
	export function stillToDo(todo: Todo): string[] {
		return [
			...(todo.roster ? [] : ['roster']),
			...(todo.date ? [] : ['day']),
			...(todo.buddy ? [] : ['buddy'])
		];
	}
	/** One line for a phone card: "Still to do: day, buddy" or "All set". */
	export function todoLine(todo: Todo): string {
		const left = stillToDo(todo);
		return left.length ? `Still to do: ${left.join(', ')}` : 'All set';
	}
</script>

<script lang="ts">
	// What a leader still has to do once someone has tried or joined: add them to the Roster, set
	// their first Sunday, pick a buddy. Each ticks itself when the hub can see it (newcomer.ts
	// enquiryTodos). Words and icons, never colour alone. `links` (the panel) adds the way to each
	// step: "Add <name> to the Roster" opens Add someone already filled from this enquiry (only its
	// number is in the address), and once they are on the Roster the day, job and buddy pickers open
	// here, posting to the person page's own action (package 6 of docs/flow-audit/PLAN.md).
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import FirstSundayPlan from './FirstSundayPlan.svelte';
	import { expand, rise } from '#lib/motion.js';
	import { firstSundayHref } from '#lib/first-sunday.js';
	import type { EnquiryTodo, ShadowPlan } from '#lib/server/newcomer.js';

	let {
		todo,
		links = false,
		enquiryId = '',
		name = '',
		plan = null,
		suggested = null,
		firstSunday = null
	}: {
		todo: EnquiryTodo;
		links?: boolean;
		enquiryId?: string;
		/** Their name as they typed it; the link uses the first word. */
		name?: string;
		plan?: ShadowPlan | null;
		suggested?: string | null;
		firstSunday?: { days: string[]; onRota: string[] } | null;
	} = $props();

	const first = $derived(name.trim().split(/\s+/)[0] || 'them');
	const rosterHref = $derived(
		enquiryId
			? `/my/team/people?team=av&from=${encodeURIComponent(enquiryId)}`
			: '/my/team/people?team=av&view=roster'
	);

	const person = $derived(todo.rota ? `/admin/people/${encodeURIComponent(todo.rota)}` : '');
	const steps = $derived([
		{ key: 'roster', label: 'On the schedule', done: todo.roster },
		{ key: 'date', label: 'Day set', done: todo.date },
		{ key: 'buddy', label: 'Buddy picked', done: todo.buddy }
	]);
	const left = $derived(steps.filter((s) => !s.done).length);
	const pickers = $derived(!!(links && todo.rota && firstSunday));
	let picking = $state(false);
	const panelId = $derived(`fs-here-${enquiryId || 'x'}`);
</script>

<div class="todo" in:rise={{ duration: 180 }}>
	<p class="sum">{left ? `${left} to do by hand` : 'All set'}</p>
	<ul>
		{#each steps as s (s.key)}
			<li class:done={s.done}>
				<span class="mark" aria-hidden="true">
					<Icon name={s.done ? 'check' : 'clock'} size={14} stroke={2.6} />
				</span>
				<span>{s.label}<span class="state">{s.done ? ', done' : ', to do'}</span></span>
			</li>
		{/each}
	</ul>
	{#if links}
		<p class="how">
			{#if !todo.rota}
				<a href={rosterHref}>Add {first} to the team</a>: their name, email and the job they ticked
				are filled in for you. This ticks itself once they are on the schedule with an email.
			{:else}
				Matched to <a href={person}>{todo.rota}</a>{todo.byName
					? ' by name only, so check it is the same person'
					: ''}.
				{#if !todo.roster}They still need an email, and "On the schedule" set to Yes.{/if}
				{#if !pickers}<a href={firstSundayHref(todo.rota)}>Set the day and buddy</a>.{/if}
			{/if}
		</p>
		{#if pickers && todo.rota && firstSunday}
			<div class="go">
				<Button
					variant="secondary"
					size="sm"
					icon="calendar"
					aria-expanded={picking}
					aria-controls={panelId}
					onclick={() => (picking = !picking)}
				>
					{todo.date && todo.buddy ? 'Change the first Sunday' : 'Set the day and buddy'}
				</Button>
			</div>
			{#if picking}
				<div class="here" id={panelId} transition:expand>
					<FirstSundayPlan
						person={todo.rota}
						base={person}
						plain
						{plan}
						days={firstSunday.days}
						buddies={firstSunday.onRota.filter((b) => b !== todo.rota)}
						suggested={suggested ?? undefined}
					/>
				</div>
			{/if}
		{/if}
	{/if}
</div>

<style>
	.todo {
		display: grid;
		gap: var(--s-1);
		width: 100%;
	}
	p,
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.sum {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 28px;
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.mark {
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		flex-shrink: 0;
		border-radius: var(--r-pill);
		background: var(--warnbg);
		color: var(--warn);
		transition:
			background var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.done .mark {
		background: var(--okbg);
		color: var(--ok);
	}
	.state {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	li {
		position: relative;
	}
	.go {
		margin-top: var(--s-2);
	}
	.here {
		padding-top: var(--s-2);
	}
	.how {
		margin-top: var(--s-2);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
