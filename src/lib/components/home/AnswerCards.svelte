<script lang="ts">
	// "Pending": one card per date that waits on the person, whichever team asked. The one solid
	// button is "I'll be there", "I can't" is plain text, and several waiting give "Accept all" in the
	// section's corner (docs/CALMER-HUB-TAKE.md). A date with more than one ask on it has "Split", which
	// answers each by itself (`splitCard`); Accept all sends the same posts as answering one at a time. Every answer is a post to an action that
	// already exists (`acceptPlan`, `declinePlan` in `src/lib/home/my-home.ts`): the AV and Creative
	// confirm, the band page's confirm and decline, the choir's `sing`, a cover ask's `answer`. The
	// person is always the signed-in one on the server. "I can't" for an AV or Creative job opens the
	// leaders' form (so they hear and find cover), and the other teams' declines go out once it is sent.
	// For a band seat or the choir it opens the worship leaders' own form (`WorshipCant`): who could do
	// it instead, a reason, and who will be told. On a card with both, that part sits in the one form.
	import { postSaid } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { Button, Sheet } from '#lib/components/ui/index.js';
	import WorshipCant from '#lib/components/worship/WorshipCant.svelte';
	import { sayAll, type CantState, type WorshipAsk } from '#lib/cant-words.js';
	import { expand } from '#lib/motion.js';
	import { dayDate, longDate } from '#lib/team.js';
	import {
		acceptPlan,
		cardDate,
		declinePlan,
		declineWith,
		musicAt,
		shootsAt,
		splitCard,
		undoPost,
		worshipAsks,
		type AnswerCard,
		type HomeShoot,
		type Post
	} from '#lib/home/my-home.js';
	import { SvelteSet } from 'svelte/reactivity';
	import HomeSection from './HomeSection.svelte';
	import StartHere from './StartHere.svelte';
	import type { HomeStart } from '#lib/home/home-cards.js';

	let {
		cards,
		wide = false,
		music = {},
		shoots = new Map(),
		oncant,
		onemail,
		helpOn = '',
		start = null
	}: {
		/** They are not trained on a job of one of these dates yet: its path, on that date's card. */
		start?: HomeStart | null;
		cards: AnswerCard[];
		/** Today, for somebody who may open the help cards: that date's card has "Something's wrong?",
		 *  as the next date's card has (NextDate), answered or not. */
		helpOn?: string;
		/** How many charts, recordings and links are on a date this person sings or plays. */
		music?: Record<string, number>;
		/** The shoots this person has a spot on, by date. */
		shoots?: ReadonlyMap<string, HomeShoot[]>;
		/** Nothing sits beside the cards: from 1280px they run in two columns. */
		wide?: boolean;
		/**
		 * Open the leaders' "I can't make it" form for the AV or Creative row; `after` runs once it is
		 * sent. `asks` are the band seats and choir Sundays on the same card, asked about in that form.
		 */
		oncant: (
			card: AnswerCard,
			after: (given: CantState) => Promise<void>,
			asks: { ask: WorshipAsk; what: string }[]
		) => void;
		/** Opens "Email my leader" on that date. */
		onemail?: (date: string) => void;
	} = $props();

	/** The card being answered, or 'all'; one answer at a time. */
	let busy = $state<string | null>(null);
	const key = (c: AnswerCard) => c.date;
	/** Dates whose asks are being answered one by one. */
	const split = new SvelteSet<string>();

	/** What the last posts said became of the people suggested. */
	let picks = '';
	/** Send posts one after another; returns the words of the first refusal, or ''. */
	async function send(posts: Post[]): Promise<string> {
		const notes: string[] = [];
		for (const p of posts) {
			try {
				const r = await postSaid(p.url, p.fields);
				if (r.picks) notes.push(r.picks);
			} catch (e) {
				return (e as Error).message;
			}
		}
		picks = sayAll(...new Set(notes));
		return '';
	}

	async function takeBack(posts: Post[]) {
		const undo = posts.map(undoPost);
		if (undo.some((u) => !u)) return;
		const problem = await send(undo as Post[]);
		if (problem) toast.show({ message: problem, tone: 'error' });
		// Somebody had already been asked: the hub says so.
		else if (picks) toast.show({ message: picks, tone: 'ok' });
	}

	async function accept(list: AnswerCard[], id: string) {
		if (busy) return;
		busy = id;
		const posts = acceptPlan(list);
		const problem = await send(posts);
		busy = null;
		if (problem) {
			// What went through has already left the list; the rest is still there to answer.
			toast.show({ message: problem, tone: 'error' });
			return;
		}
		const when = list.length === 1 ? dayDate(list[0].date) : `${list.length} dates`;
		toast.show({
			message: `Thanks, you'll be there on ${when}.`,
			tone: 'ok',
			...(posts.every((p) => undoPost(p)) ? { undo: () => takeBack(posts) } : {})
		});
	}

	async function cant(c: AnswerCard, id: string) {
		if (busy) return;
		const plan = declinePlan(c);
		if (plan.sheet) {
			// The leaders' form first; once it is sent, the other teams hear too.
			oncant(
				c,
				async (given) => {
					const problem = await send(declineWith(plan.posts, given));
					if (problem) toast.show({ message: problem, tone: 'error' });
					else if (picks) toast.show({ message: picks, tone: 'ok' });
				},
				worshipAsks(c)
			);
			return;
		}
		if (worshipAsks(c).length) {
			given = { picks: {}, reason: '' };
			asking = { card: c, id };
			open = true;
			return;
		}
		await decline(c, id, plan.posts);
	}

	/** The worship leaders' form, for a card that only holds band seats and the choir. */
	let asking = $state<{ card: AnswerCard; id: string } | null>(null);
	let open = $state(false);
	let given = $state<CantState>({ picks: {}, reason: '' });
	async function sendAsking(e: SubmitEvent) {
		e.preventDefault();
		if (!asking || busy) return;
		const { card, id } = asking;
		if (await decline(card, id, declineWith(declinePlan(card).posts, given))) open = false;
	}

	async function decline(c: AnswerCard, id: string, posts: Post[]): Promise<boolean> {
		busy = id;
		const problem = await send(posts);
		busy = null;
		if (problem) {
			toast.show({ message: problem, tone: 'error' });
			return false;
		}
		toast.show({
			message: sayAll(`Noted for ${dayDate(c.date)}. The leaders will find someone.`, picks),
			tone: 'ok',
			...(posts.every((p) => undoPost(p)) ? { undo: () => takeBack(posts) } : {})
		});
		return true;
	}
</script>

{#snippet asks(c: AnswerCard, part: boolean, canSplit = false)}
	{@const id = part ? c.items[0].key : key(c)}
	{@const what = part ? `${c.items.map((i) => i.name).join(', ')} on ` : ''}
	<ul class="items">
		{#each c.items as it (it.key)}
			<li class="item">
				<span class="bar" style:background="var(--{it.tone})" aria-hidden="true"></span>
				<span class="name">{it.name}</span>
				<span class="tag">{it.tag}</span>
			</li>
		{/each}
	</ul>
	{#if part && c.when}<p class="when">{c.when}</p>{/if}
	{#if start?.date === c.date.slice(0, 10) && (!part || c.av)}<StartHere {start} />{/if}
	<div class="btns">
		{#if canSplit}
			<span class="first">
				<Button variant="quiet" disabled={!!busy} onclick={() => split.add(key(c))}>
					Split<span class="visually-hidden">
						: answer each ask on {longDate(c.date)} by itself
					</span>
				</Button>
			</span>
		{/if}
		<Button variant="quiet" disabled={!!busy} onclick={() => cant(c, id)}>
			I can't<span class="visually-hidden"> make {what}{longDate(c.date)}</span>
		</Button>
		<Button
			variant={part ? 'secondary' : 'primary'}
			busy={busy === id}
			disabled={!!busy}
			onclick={() => accept([c], id)}
		>
			I'll be there<span class="visually-hidden">, {what}{longDate(c.date)}</span>
		</Button>
	</div>
{/snippet}

{#if cards.length}
	<HomeSection title="Pending" count={cards.length}>
		{#snippet action()}
			{#if cards.length > 1}
				<button
					type="button"
					class="all"
					disabled={!!busy}
					aria-label="Accept all {cards.length} dates"
					onclick={() => accept(cards, 'all')}
				>
					{busy === 'all' ? 'Saving' : 'Accept all'}
				</button>
			{/if}
		{/snippet}
		<ul class="cards" class:wide>
			{#each cards as c (key(c))}
				{@const parts = splitCard(c)}
				{@const apart = parts.length > 1 && split.has(key(c))}
				{@const mail = !!onemail && c.items.some((i) => i.kind !== 'cover')}
				{@const help = !!helpOn && c.date.slice(0, 10) === helpOn}
				<li class="card" transition:expand>
					<h3 class="date">
						{cardDate(c.date)}<span class="visually-hidden"> ({longDate(c.date)})</span>
					</h3>
					{#if c.when && !apart}<p class="when">{c.when}</p>{/if}
					{#if music[c.date]}
						<a class="music" href={musicAt(c.date)}>
							Music, {music[c.date] === 1 ? '1 file' : `${music[c.date]} files`}<span
								class="visually-hidden"
							>
								for {longDate(c.date)}
							</span>
						</a>
					{/if}
					{#each shoots.get(c.date) ?? [] as s (s.id)}
						<a class="music" href={shootsAt(c.date)}>Shoot: {s.title}{s.sub ? `, ${s.sub}` : ''}</a>
					{/each}
					{#if mail || help}
						<div class="ways">
							{#if help}<a class="music" href="/my/help">Something's wrong?</a>{/if}
							{#if mail}
								<button type="button" class="music mail" onclick={() => onemail?.(c.date)}>
									Email my leader<span class="visually-hidden"> about {longDate(c.date)}</span>
								</button>
							{/if}
						</div>
					{/if}
					{#if apart}
						<ul class="parts">
							{#each parts as p (p.items[0].key)}
								<li class="part" transition:expand>{@render asks(p, true)}</li>
							{/each}
						</ul>
						<div class="btns">
							<Button variant="quiet" disabled={!!busy} onclick={() => split.delete(key(c))}>
								Answer together<span class="visually-hidden"> for {longDate(c.date)}</span>
							</Button>
						</div>
					{:else}
						{@render asks(c, false, parts.length > 1)}
					{/if}
				</li>
			{/each}
		</ul>
	</HomeSection>
{/if}

<Sheet bind:open title={asking ? `Can't make ${dayDate(asking.card.date)}?` : "Can't make it?"}>
	{#if asking}
		{@const a = asking}
		{#key a.id}
			<form class="cant" onsubmit={sendAsking}>
				<WorshipCant id="home" items={worshipAsks(a.card)} bind:given />
				<div class="btns">
					<Button variant="quiet" type="button" onclick={() => (open = false)}>
						Keep my place
					</Button>
					<Button type="submit" busy={busy === a.id}>Tell the worship leaders</Button>
				</div>
			</form>
		{/key}
	{/if}
</Sheet>

<style>
	/* One surface of cards divided by a hairline (the gap shows the hairline colour). */
	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--ring-w-1);
		background: var(--ln);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		overflow: hidden;
	}
	.card {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		padding: var(--s-4);
		background: var(--sf);
	}
	@media (min-width: 1280px) {
		.cards.wide {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.cards.wide .card:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}
	}
	.date {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		color: var(--ink);
	}
	.when {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.music {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-size: var(--t-sm);
		color: var(--acc);
	}
	.ways {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-5);
	}
	.mail {
		padding: 0;
		border: 0;
		background: none;
		font-family: inherit;
		cursor: pointer;
		text-decoration: underline;
	}
	.mail:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
		border-radius: var(--r-xs);
	}
	.items {
		list-style: none;
		margin: var(--s-3) 0 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.item {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		min-width: 0;
		flex-wrap: wrap;
	}
	/* The job's colour, always beside its name. */
	.bar {
		align-self: stretch;
		flex: none;
		width: var(--s-1);
		min-height: var(--s-5);
		border-radius: var(--r-hair);
	}
	.name {
		font-size: var(--t-base);
		color: var(--ink);
	}
	.tag {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.parts {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.part + .part {
		margin-top: var(--s-3);
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.part .when {
		margin-top: var(--s-1);
	}
	.cant {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.first {
		margin-inline-end: auto;
	}
	.btns {
		display: flex;
		flex-wrap: wrap;
		white-space: nowrap;
		justify-content: flex-end;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-3);
	}
	.all {
		all: unset;
		box-sizing: border-box;
		cursor: pointer;
		font-size: var(--t-sm);
		color: var(--acc);
		white-space: nowrap;
		padding-block: var(--s-2);
		margin-block: calc(var(--s-2) * -1);
	}
	/* 44px to press, without moving the heading beside it. */
	@media (pointer: coarse) {
		.all {
			padding-block: calc((var(--tap) - 1lh) / 2);
			margin-block: calc((1lh - var(--tap)) / 2);
		}
	}
	.all:hover {
		text-decoration: underline;
	}
	.all:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
		border-radius: var(--r-xs);
	}
	.all:disabled {
		opacity: 0.6;
		cursor: default;
	}
</style>
