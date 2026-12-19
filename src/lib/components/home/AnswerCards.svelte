<script lang="ts">
	// "Pending": one card per date that waits on the person, whichever team asked. The one solid
	// button is "I'll be there", "I can't" is plain text, and several waiting give "Accept all" in the
	// section's corner (docs/CALMER-HUB-TAKE.md). A date with more than one ask on it has "Split", which
	// answers each by itself (`splitCard`); Accept all sends the same posts as answering one at a time. Every answer is a post to an action that
	// already exists (`acceptPlan`, `declinePlan` in `src/lib/home/my-home.ts`): the AV and Creative
	// confirm, the band page's confirm and decline, the choir's `sing`, a cover ask's `answer`. The
	// person is always the signed-in one on the server. "I can't" for an AV or Creative job opens the
	// leaders' form (so they hear and find cover), and the other teams' declines go out once it is sent.
	import { postAction } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { Button } from '#lib/components/ui/index.js';
	import { expand } from '#lib/motion.js';
	import { dayDate, longDate } from '#lib/team.js';
	import {
		acceptPlan,
		cardDate,
		declinePlan,
		musicAt,
		shootsAt,
		splitCard,
		undoPost,
		type AnswerCard,
		type HomeShoot,
		type Post
	} from '#lib/home/my-home.js';
	import { SvelteSet } from 'svelte/reactivity';
	import HomeSection from './HomeSection.svelte';

	let {
		cards,
		wide = false,
		music = {},
		shoots = new Map(),
		oncant
	}: {
		cards: AnswerCard[];
		/** How many charts, recordings and links are on a date this person sings or plays. */
		music?: Record<string, number>;
		/** The shoots this person has a spot on, by date. */
		shoots?: ReadonlyMap<string, HomeShoot[]>;
		/** Nothing sits beside the cards: from 1280px they run in two columns. */
		wide?: boolean;
		/** Open the leaders' "I can't make it" form for the AV or Creative row; `after` runs once it is sent. */
		oncant: (card: AnswerCard, after: () => Promise<void>) => void;
	} = $props();

	/** The card being answered, or 'all'; one answer at a time. */
	let busy = $state<string | null>(null);
	const key = (c: AnswerCard) => c.date;
	/** Dates whose asks are being answered one by one. */
	const split = new SvelteSet<string>();

	/** Send posts one after another; returns the words of the first refusal, or ''. */
	async function send(posts: Post[]): Promise<string> {
		for (const p of posts) {
			try {
				await postAction(p.url, p.fields);
			} catch (e) {
				return (e as Error).message;
			}
		}
		return '';
	}

	async function takeBack(posts: Post[]) {
		const undo = posts.map(undoPost);
		if (undo.some((u) => !u)) return;
		const problem = await send(undo as Post[]);
		if (problem) toast.show({ message: problem, tone: 'error' });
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
			oncant(c, async () => {
				const problem = await send(plan.posts);
				if (problem) toast.show({ message: problem, tone: 'error' });
			});
			return;
		}
		busy = id;
		const problem = await send(plan.posts);
		busy = null;
		if (problem) return void toast.show({ message: problem, tone: 'error' });
		toast.show({
			message: `Noted for ${dayDate(c.date)}. The leaders will find someone.`,
			tone: 'ok',
			...(plan.posts.every((p) => undoPost(p)) ? { undo: () => takeBack(plan.posts) } : {})
		});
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
