<script lang="ts">
	// An event or shoot card in a message (build A2, DESIGN.md "Event cards"). Title, when and where,
	// who is going (first names, from the board itself) and the places still open. Yes, Maybe and
	// No: Yes takes a place through the board's own path, so its rules (one place each, training,
	// full, closed) are the board's; with more than one open place it asks which. Maybe and No are
	// your own answer. Giving a place back happens on the board ("Open the board"). A reader whose
	// team cannot see the event sees one quiet line instead.
	import type { CardAnswer, CardView } from '#lib/chat-poll.js';
	import Icon from '../Icon.svelte';

	let {
		card,
		onanswer
	}: {
		card: CardView;
		onanswer: (answer: CardAnswer, choice?: string) => Promise<string | null>;
	} = $props();

	const uid = $props.id();
	let busy = $state(false);
	let note = $state('');
	let choosing = $state(false);

	async function answer(a: CardAnswer, choice?: string) {
		if (card.hidden) return;
		if (a === 'yes' && !choice && card.choices.length > 1) {
			choosing = true;
			return;
		}
		busy = true;
		note = (await onanswer(a, choice)) ?? '';
		busy = false;
		choosing = false;
	}
	const ANSWERS: { key: CardAnswer; word: string }[] = [
		{ key: 'yes', word: 'Yes' },
		{ key: 'maybe', word: 'Maybe' },
		{ key: 'no', word: 'No' }
	];
</script>

{#if card.hidden}
	<p class="quiet">{card.kind === 'shoot' ? 'A shoot' : 'An event'} your team can’t open.</p>
{:else}
	<div class="ev" role="group" aria-labelledby="{uid}-t">
		<div class="top">
			<span class="ic" aria-hidden="true">
				<Icon name={card.kind === 'shoot' ? 'camera' : 'calendar'} size={20} />
			</span>
			<div class="words">
				<p class="kind">{card.kind === 'shoot' ? 'Shoot' : 'Event'}</p>
				<p class="title" id="{uid}-t">{card.title}</p>
				<p class="when">{card.when}{card.place ? ` · ${card.place}` : ''}</p>
			</div>
		</div>
		<p class="who">
			{#if card.going.length}
				<span><strong>Going:</strong> {card.going.join(', ')}</span>
			{/if}
			{#if card.maybe.length}<span><strong>Maybe:</strong> {card.maybe.join(', ')}</span>{/if}
			<span>
				{card.open
					? `${card.open} ${card.open === 1 ? 'place' : 'places'} open`
					: 'Every place is taken'}
			</span>
		</p>
		{#if !card.closed || card.mine}
			<div class="answers" role="group" aria-label="Your answer">
				{#each ANSWERS as a (a.key)}
					<button
						type="button"
						class="ans"
						class:on={card.mine === a.key}
						aria-pressed={card.mine === a.key}
						disabled={busy ||
							card.mine === 'yes' ||
							(a.key === 'yes' && (!card.mayTake || card.closed || !card.open))}
						onclick={() => answer(a.key)}
					>
						{#if card.mine === a.key}<Icon name="check" size={14} stroke={2.6} />{/if}
						{a.word}
					</button>
				{/each}
			</div>
		{:else}
			<p class="quiet">This one is closed now.</p>
		{/if}
		{#if choosing}
			<div class="choices" role="group" aria-label="Pick a place">
				{#each card.choices as c (c.id)}
					<button type="button" class="ans" disabled={busy} onclick={() => answer('yes', c.id)}>
						{c.label} <span class="n">{c.open} open</span>
					</button>
				{/each}
				<button type="button" class="link" onclick={() => (choosing = false)}>Cancel</button>
			</div>
		{/if}
		<a class="link" href={card.href}>
			{card.mine === 'yes' ? 'Open the board to change your place' : 'Open the board'}
		</a>
		{#if note}<p class="note" role="status">{note}</p>{/if}
	</div>
{/if}

<style>
	.ev {
		display: grid;
		gap: var(--s-2);
		width: min(100%, calc(var(--s-16) * 6));
		margin-block: var(--s-1);
		padding: var(--s-3);
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--ring);
	}
	.top {
		display: flex;
		gap: var(--s-2);
	}
	.ic {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--input-h);
		height: var(--input-h);
		border-radius: var(--r-sm);
		background: var(--accbg);
		color: var(--acc);
	}
	.words {
		display: grid;
		min-width: 0;
	}
	.words p,
	.who,
	.note,
	.quiet {
		margin: 0;
	}
	.kind {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.title {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.when,
	.who,
	.note,
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
	}
	.who strong {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.answers,
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.answers .ans {
		flex: 1;
	}
	.ans {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-1);
		min-height: var(--input-h);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--sf2);
		box-shadow: var(--ring);
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-medium);
		cursor: pointer;
		transition: background var(--dur-1) var(--ease-out);
	}
	.ans:hover:not(:disabled) {
		background: var(--sf);
	}
	.ans.on {
		background: var(--accbg);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--acc);
		color: var(--ink);
	}
	.ans:disabled:not(.on) {
		color: var(--ink2);
		cursor: default;
	}
	.n {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.link {
		justify-self: start;
		padding: 0;
		border: 0;
		background: none;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
		text-underline-offset: 0.15em; /* raw-ok: underline gap, a type detail */
	}
	.ans:focus-visible,
	.link:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the control */
	}
	@media (prefers-reduced-motion: reduce) {
		.ans {
			transition: none;
		}
	}
</style>
