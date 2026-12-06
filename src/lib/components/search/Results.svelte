<script lang="ts">
	// Search results in groups, for the palette and /search: the direct answer, the answer
	// card, then each kind with its count. Rows are links (class `row`); one per group is in
	// the Tab order, so Tab moves between groups and the arrow keys move through the rows
	// (the parent handles arrows with `moveRow`). `lead` goes after the cards, before the
	// groups: the written answer for a symptom, so it sits under the help card, not far below.
	import type { Snippet } from 'svelte';
	import type { AnswerCard, StructuredAnswer } from '#lib/search/kinds.js';
	import type { ViewGroup, ViewHit } from '#lib/search/view.js';
	import { sem } from '#lib/semantics.js';
	import IconTile from '../ui/IconTile.svelte';
	import Icon from '../Icon.svelte';
	import Chips from './Chips.svelte';
	import Marked from './Marked.svelte';
	import { optionalMenu, type CtxSpec } from '../ui/context-menu.svelte.js';

	let {
		groups,
		answer = null,
		structured = null,
		columns = false,
		onchoose,
		onmore,
		lead,
		stagger = false,
		limit,
		rowmenu
	}: {
		groups: ViewGroup[];
		answer?: AnswerCard | null;
		structured?: StructuredAnswer | null;
		/** The results page: each group one headed card, stacked in one column (2026-12-05). */
		columns?: boolean;
		onchoose?: (e: MouseEvent, hit: ViewHit | null, href: string) => void;
		/** A "See all" for a group that has more than it shows. */
		onmore?: (kind: string) => string;
		lead?: Snippet;
		/** The palette: the first six rows rise in one after another as they arrive. Rows are
		 *  keyed, so a row that stays while the words change does not move again. */
		stagger?: boolean;
		/** The results page with every kind showing: this many rows a group, then "See all". */
		limit?: number;
		/** A row's own right-click menu (the results page). */
		rowmenu?: (hit: ViewHit, kind: string, label: string) => CtxSpec | null;
	} = $props();

	const external = (href: string) => /^https?:/.test(href);
	// The card stands in for its own row.
	const cut = (g: ViewGroup): ViewGroup => (limit ? { ...g, hits: g.hits.slice(0, limit) } : g);
	const shown = $derived(
		(answer
			? groups
					.map((g) => ({
						...g,
						// A help card is shown whole; elsewhere only the matched row is repeated.
						hits: g.hits.filter((h) =>
							answer.hit.kind === 'help' ? h.ref !== answer.hit.ref : h.uid !== answer.hit.uid
						)
					}))
					.filter((g) => g.hits.length)
			: groups
		).map(cut)
	);
	// Where each group's rows start in the whole list, so the stagger counts across groups.
	const starts = $derived(
		shown.reduce<number[]>(
			(acc, g, i) => [...acc, i ? acc[i - 1] + shown[i - 1].hits.length : 0],
			[]
		)
	);
	const kindSem = (kind: string) => sem(`find-${kind}`);
	// A help card's ref is "help:<slug>"; its guided walk-through is /my/help/walk/<slug>.
	const walkHref = $derived(
		answer?.hit.kind === 'help' && answer.hit.ref.startsWith('help:')
			? `/my/help/walk/${encodeURIComponent(answer.hit.ref.slice(5))}`
			: null
	);
</script>

{#if structured}
	<section class="card direct" aria-labelledby="sr-direct">
		<IconTile sem="find-sunday" icon="check" />
		<div class="body">
			<h2 id="sr-direct" class="c-title">{structured.title}</h2>
			{#if structured.lines.length}
				<dl>
					{#each structured.lines as l, i (i)}
						<div>
							<dt>{l.label}</dt>
							<dd>{l.value}</dd>
						</div>
					{/each}
				</dl>
			{:else if structured.empty}
				<p>{structured.empty}</p>
			{/if}
			<a
				class="row go"
				href={structured.link.href}
				onclick={(e) => onchoose?.(e, null, structured.link.href)}
			>
				{structured.link.label}<Icon name="arrow-right" size={16} />
			</a>
		</div>
	</section>
{/if}

{#if answer}
	<section class="card" aria-labelledby="sr-answer" data-hue={kindSem(answer.hit.kind).hue}>
		<IconTile sem="find-{answer.hit.kind}" />
		<div class="body">
			<p class="kind">{answer.hit.kind === 'help' ? "Something's wrong?" : 'Best answer'}</p>
			<h2 id="sr-answer" class="c-title">
				{answer.hit.title}{#if answer.hit.heading && answer.hit.kind !== 'help'}<span class="sub">
						{answer.hit.heading}
					</span>{/if}
			</h2>
			{#if walkHref}
				<!-- Guided fixes (docs/DESIGN.md "Guided fixes"): the card a step at a time, first so
				     it is above the fold on a phone. -->
				<a class="row go walk" href={walkHref} onclick={(e) => onchoose?.(e, answer.hit, walkHref)}>
					<Icon name="bulb" size={18} />Walk me through it
				</a>
			{/if}
			{#if answer.text}<p>
					<Marked
						text={answer.text}
						marks={answer.hit.snippet.text === answer.text ? answer.hit.snippet.marks : []}
					/>
				</p>{/if}
			{#if answer.next.length}
				<ol class="next">
					{#each answer.next as n (n.href + n.heading)}
						<li>
							{#if !/^(Try|Step) \d/.test(n.heading)}<strong>{n.heading}.</strong>{/if}
							{n.text}
						</li>
					{/each}
				</ol>
			{/if}
			<Chips jobs={answer.hit.jobs} room={answer.hit.room} page={answer.hit.page} />
			<a
				class="row go"
				href={answer.open.href}
				onclick={(e) => onchoose?.(e, answer.hit, answer.open.href)}
			>
				{answer.open.label}<Icon name="arrow-right" size={16} />
			</a>
		</div>
	</section>
{/if}

{@render lead?.()}

<div class="groups" class:columns>
	{#each shown as g, gi (g.kind)}
		<section aria-labelledby="sr-{g.kind}" class="group" class:wrong={g.kind === 'wrong'}>
			<h2 id="sr-{g.kind}" class="g-head">
				{g.label}<span class="n">{g.count}</span>
				{#if onmore && g.count > g.hits.length}
					<a class="more" href={onmore(g.kind)}>
						See all {g.count}<span class="visually-hidden"> {g.label.toLowerCase()}</span>
					</a>
				{/if}
			</h2>
			<ul>
				{#each g.hits as h, i (h.uid || h.ref + h.href)}
					{@const at = (starts[gi] ?? 0) + i}
					<li class:st={stagger && at < 6} style:--i={stagger && at < 6 ? at : undefined}>
						<a
							class="row hit"
							href={h.href}
							data-group={g.kind}
							tabindex={i ? -1 : 0}
							target={external(h.href) ? '_blank' : undefined}
							rel={external(h.href) ? 'noopener' : undefined}
							onclick={(e) => onchoose?.(e, h, h.href)}
							use:optionalMenu={rowmenu ? () => rowmenu(h, g.kind, g.label) : undefined}
						>
							<IconTile sem="find-{h.kind}" />
							<span class="r-body">
								<span class="r-title">
									<Marked text={h.title} marks={h.titleMarks} />{#if external(h.href)}<span
											class="visually-hidden"
										>
											(opens another site)
										</span>{/if}
									{#if h.heading}<span class="r-head">{h.heading}</span>{/if}
								</span>
								{#if h.note}<span class="r-note">{h.note}</span>{/if}
								{#if h.snippet.text}
									<span class="r-snip">
										<Marked text={h.snippet.text} marks={h.snippet.marks} />
									</span>
								{/if}
								<!-- Where it sits and its chips share one line (2026-12-05 polish), so a row is
								     title, words, then one quiet line to place it. -->
								<span class="r-meta">
									{#if h.where}<span class="r-where">{h.where}</span>{/if}
									<Chips jobs={h.jobs} room={h.room} status={h.status} page={h.page} />
								</span>
								{#if h.why}
									<span class="r-why">
										{h.score}: {h.why.map((w) => `${w.reason} ${w.points}`).join(', ')}
									</span>
								{/if}
							</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

<style>
	.card {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
		padding: var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: inset 0 0 0 var(--ring-w-2)
			color-mix(in srgb, var(--hue, var(--acc)) 45%, transparent);
	}
	.direct {
		--hue: var(--acc);
	}
	.body {
		min-width: 0;
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.kind {
		margin: 0;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.c-title {
		margin: 0;
		font-size: var(--t-md);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.sub {
		display: block;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.body p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
		gap: var(--s-2);
		margin: 0;
	}
	dl div {
		display: flex;
		flex-direction: column;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf);
	}
	dt {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	dd {
		margin: 0;
		font-weight: var(--w-bold);
		overflow-wrap: anywhere;
	}
	.next {
		margin: 0;
		padding-left: var(--s-5);
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.go {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-5);
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
		font-weight: var(--w-bold);
		text-decoration: none;
	}
	.go.walk {
		background: var(--btn);
		color: var(--btnink);
	}
	.groups {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.columns {
		gap: var(--gutter, var(--s-4));
	}
	.columns .group {
		padding: var(--s-1) var(--s-2) var(--s-2);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.columns .g-head {
		padding: var(--s-2) var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink);
	}
	.columns .hit {
		min-height: var(--row-list, 56px);
		padding: var(--s-2h) var(--s-3);
	}
	.columns li + li .hit {
		box-shadow: inset 0 1px 0 var(--ln);
		border-radius: 0;
	}
	.columns li + li .hit:hover,
	.columns li + li .hit:focus-visible {
		border-radius: var(--r-sm);
		box-shadow: none;
	}
	.g-head {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		padding: var(--s-2) var(--s-3) var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.wrong .g-head {
		color: var(--ink);
	}
	.n {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf2);
		font-size: var(--t-xs);
	}
	.more {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		color: var(--acc);
		font-weight: var(--w-bold);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.hit {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		min-height: 56px;
		padding: var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	.hit:hover,
	.hit:focus-visible {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: -3px;
	}
	.r-body {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.r-title {
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.r-head {
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.r-head::before {
		content: ' · ';
	}
	.r-note {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.r-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	.r-meta:empty {
		display: none;
	}
	.r-where {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.r-snip {
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink2);
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.r-why {
		font-size: var(--t-xs);
		font-family: monospace;
		color: var(--ink2);
	}
	/* The palette's first six rows rise in one after another (DESIGN.md "Menus and the palette
	   open"); `both` keeps a waiting row hidden only for its few ms of delay. */
	.st {
		animation: sr-in var(--dur-2) var(--ease-out) both;
		animation-delay: calc(var(--i, 0) * var(--dur-stagger));
	}
	@keyframes sr-in {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.st {
			animation: none;
		}
	}
</style>
