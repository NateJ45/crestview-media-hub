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
	// What a coordinator still has to do by hand once someone has tried or joined: add them to
	// the Roster, set their first Sunday, pick a buddy. Each ticks itself when the
	// hub can see it (newcomer.ts enquiryTodos). Words and icons, never colour alone. Nothing
	// here writes the Roster or sends anything: the link opens the Roster page. `links` (the panel) adds the
	// way to each step.
	import Icon from '../Icon.svelte';
	import { rise } from '#lib/motion.js';
	import type { EnquiryTodo } from '#lib/server/newcomer.js';

	let {
		todo,
		links = false,
		enquiryId = ''
	}: { todo: EnquiryTodo; links?: boolean; enquiryId?: string } = $props();

	// The hub's Roster page opens ready to add this person; only the enquiry's number is in the
	// address, never a name, email or phone.
	const rosterHref = $derived(
		enquiryId ? `/admin/roster?from=${encodeURIComponent(enquiryId)}` : '/admin/roster'
	);

	const person = $derived(todo.rota ? `/admin/people/${encodeURIComponent(todo.rota)}` : '');
	const steps = $derived([
		{ key: 'roster', label: 'On the Roster', done: todo.roster },
		{ key: 'date', label: 'Day set', done: todo.date },
		{ key: 'buddy', label: 'Buddy picked', done: todo.buddy }
	]);
	const left = $derived(steps.filter((s) => !s.done).length);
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
				<a href={rosterHref}>Add them on the Roster page</a> with "On rota" and their email, so they can
				sign in. It can also be done in the Sheet's Roster tab. This ticks itself after the next sync.
			{:else}
				Matched to <a href={person}>{todo.rota}</a>{todo.byName
					? ' by name only, so check it is the same person'
					: ''}. <a href="{person}#first-sunday">Set the day and buddy</a>.
				{#if !todo.roster}Their Roster row needs "On rota" and an email.{/if}
			{/if}
		</p>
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
	.how {
		margin-top: var(--s-2);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
