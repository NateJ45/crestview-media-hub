<script lang="ts">
	// One person who signed up, as a row of the list (docs/DESIGN.md "Sign-ups list"): who, what for,
	// how long they have waited or who answered them, what they asked, and the one or two things a
	// leader does about it. The address is not here; the panel the name opens has it.
	import { Button, Menu, StatusChip } from '../ui/index.js';
	import { contextMenu } from '../ui/context-menu.svelte.js';
	import SignupSent from './SignupSent.svelte';
	import { todoLine } from './EnquiryTodo.svelte';
	import { MOVES, firstWord, stageWords, type SignupWay } from '#lib/signups.js';
	import { onWords, sinceWords } from '#lib/since.js';
	import type { EnquiryStage } from '#lib/server/enquiries.js';
	import type { SignupRows } from '#lib/server/enquiries-route.js';

	let {
		s,
		way,
		asking = false,
		lead = false,
		onopen,
		onreply,
		onnot,
		onmove
	}: {
		s: SignupRows[number];
		way: SignupWay;
		/** Reply was pressed, so the row asks whether it went. */
		asking?: boolean;
		/** The longest wait: the one filled button on the page, and what the tour points at. */
		lead?: boolean;
		onopen: () => void;
		onreply: () => void;
		onnot: () => void;
		/** Left out for whoever only reads: then nothing that changes the sign-up is offered. */
		onmove?: (to: EnquiryStage) => void;
	} = $props();

	const first = $derived(firstWord(s.name));
	const waiting = $derived(s.stage === 'new');
	const open = $derived(s.stage !== 'joined' && s.stage !== 'closed');
	// A name only: somebody off the schedule is kept under a key, never shown.
	const by = $derived(
		s.mine ? 'You' : s.movedBy && !/[:@]/.test(s.movedBy) ? s.movedBy : 'A leader'
	);
	const state = $derived(
		waiting
			? `Waiting ${sinceWords(s.when)}`
			: s.stage === 'contacted'
				? `${by} answered ${onWords(s.movedAt)}`
				: [stageWords(s.stage), onWords(s.movedAt)].filter(Boolean).join(' ')
	);
	const items = $derived([
		{ label: 'Open', onselect: onopen },
		...(way.reply && !waiting ? [{ label: 'Write to them', href: way.reply.href }] : []),
		...MOVES.filter((m) => onmove && m.to !== s.stage).map((m) => ({
			label: m.press,
			onselect: () => onmove?.(m.to)
		}))
	]);
</script>

<li
	class="row"
	data-tour={lead ? 'enquiry-card' : undefined}
	use:contextMenu={() => ({ label: s.name, groups: [items] })}
>
	<div class="who">
		<button type="button" class="name" id="signup-{s.id}" onclick={onopen}>{s.name}</button>
		<p class="meta">{[s.job, way.whose].filter(Boolean).join(' · ')}</p>
		<p class="state" class:waiting>{state.trim()}</p>
		{#if s.todo && (s.stage === 'tried' || s.stage === 'joined')}
			<p class="meta">{todoLine(s.todo)}</p>
		{/if}
		{#if s.emailed === 'failed' && waiting}
			<p><StatusChip label="The email to the leaders did not go" tone="warn" icon="alert" /></p>
		{/if}
	</div>
	<p class="ask">{s.question ? `“${s.question}”` : ''}</p>
	<div class="acts">
		{#if waiting && way.reply}
			<Button
				href={way.reply.href}
				icon={way.reply.by === 'email' ? 'mail' : 'chat'}
				variant={lead && !asking ? 'primary' : 'secondary'}
				onclick={onreply}
			>
				{way.reply.by === 'email' ? 'Reply' : 'Text'}<span class="visually-hidden"> {first}</span>
			</Button>
		{/if}
		{#if open && onmove && s.todo?.rota}
			<Button type="button" variant="secondary" onclick={() => onmove('joined')}>
				They joined
			</Button>
		{:else if open && way.add}
			<Button href={way.add} variant={waiting ? 'quiet' : 'secondary'} icon="plus">
				Add to the team
			</Button>
		{:else if open && s.bring && !s.bring.done}
			<Button type="button" variant={waiting ? 'quiet' : 'secondary'} icon="plus" onclick={onopen}>
				Add to the {s.bring.place === 'choir' ? 'choir' : 'band'}
			</Button>
		{/if}
	</div>
	<div class="more"><Menu icon="more" label="More for {s.name}" {items} /></div>
	{#if asking && waiting && way.reply}
		<div class="under">
			<SignupSent
				{first}
				by={way.reply.by}
				contact={s.contact}
				note={way.note}
				onsent={() => onmove?.('contacted')}
				{onnot}
			/>
		</div>
	{/if}
</li>

<style>
	/* On a phone the menu stands by the name and the buttons have a line of their own. */
	.row {
		display: grid;
		grid-template-areas:
			'who more'
			'ask ask'
			'acts acts'
			'under under';
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 0 var(--s-5);
		padding: var(--s-3) var(--s-4);
	}
	.row:not(:first-child) {
		border-top: 1px solid var(--ln);
	}
	.who {
		grid-area: who;
		display: grid;
		gap: var(--s-1);
		justify-items: start;
		min-width: 0;
	}
	p {
		margin: 0;
	}
	.name {
		min-height: 44px;
		margin: calc(var(--s-2) * -1) 0 calc(var(--s-2) * -1) calc(var(--s-1) * -1);
		padding: 0 var(--s-1);
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-bold);
		text-align: left;
		cursor: pointer;
	}
	.name:hover {
		color: var(--acc);
		text-decoration: underline;
	}
	.name:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
		border-radius: var(--r-sm);
	}
	.meta,
	.state {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.state.waiting {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	/* Three lines at most; the panel has all of it. */
	.ask {
		grid-area: ask;
		margin-top: var(--s-2);
		display: -webkit-box;
		overflow: hidden;
		overflow-wrap: anywhere;
		-webkit-box-orient: vertical;
		line-clamp: 3;
		-webkit-line-clamp: 3;
	}
	.ask:empty {
		display: none;
	}
	.acts {
		grid-area: acts;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-2);
	}
	.acts:empty {
		display: none;
	}
	.more {
		grid-area: more;
		margin-right: calc(var(--s-2) * -1);
	}
	.under {
		grid-area: under;
		margin-top: var(--s-3);
	}
	/* The list's own columns (SignupList), so the buttons of every row start in one line. */
	@media (min-width: 1024px) {
		.row {
			grid-column: 1 / -1;
			grid-template-areas: 'who ask acts more' 'under under under under';
			grid-template-columns: subgrid;
			align-items: center;
		}
		.ask,
		.acts {
			margin-top: 0;
		}
	}
</style>
