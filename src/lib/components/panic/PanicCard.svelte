<script lang="ts">
	// One "Something's wrong" card, drawn for a dark, noisy booth: the symptom, up to five
	// big numbered steps to tick off, who to grab, and the safe fallback. Used by PanicCards
	// and as the live preview in the editor (docs/DESIGN.md "Panic cards"). "Who to grab" is the
	// writer's own words, a role; `who` draws the people that is today under them.
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { can, type AnyRole } from '#lib/capabilities.js';
	import { withFrom } from '#lib/back-link.js';
	import Badge from '#lib/components/ui/Badge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import StatusChip from '#lib/components/ui/StatusChip.svelte';
	import TermText from '#lib/components/ui/TermText.svelte';
	import { termMatcher, type GlossaryTerm } from '#lib/glossary-match.js';
	import { markLinkTexts, placeMatcher, placesFor } from '#lib/hub-places.js';
	import { jobWords } from '#lib/gear.js';
	import type { PanicCardView } from '#lib/panic.js';
	import GearState from '../gear/GearState.svelte';
	import Icon from '../Icon.svelte';

	let {
		card,
		tried = [],
		ontry,
		headingId,
		level = 2,
		mapInNewTab = false,
		who
	}: {
		/** Under "Who to grab": the people it is today (WhoToday). */
		who?: Snippet;
		/** Open "Show on the map" in a new tab: the live sheet must keep the run on screen. */
		mapInNewTab?: boolean;
		card: PanicCardView;
		/** Step numbers (1 to 5) already tried. */
		tried?: number[];
		/** Leave out for a read-only preview. */
		ontry?: (step: number) => void;
		headingId?: string;
		level?: 2 | 3;
	} = $props();

	// Glossary words and hub places in "Who to grab" and "If all else fails" (the steps are
	// buttons, and a term or link inside a button is not allowed, so they stay plain). Readers
	// only, not the editor's preview.
	const terms = $derived(ontry ? ((page.data as { terms?: GlossaryTerm[] }).terms ?? []) : []);
	const places = $derived(
		ontry ? placesFor((page.data as { myRoles?: AnyRole[] }).myRoles, page.url.pathname) : []
	);
	const after = $derived(
		markLinkTexts(
			[card.grab, card.fallback],
			places.length ? placeMatcher(places) : null,
			terms.length ? termMatcher(terms) : null
		)
	);
</script>

<article class="pc" style:--jobc={card.job ? `var(--${card.job}solid)` : 'var(--sky)'}>
	<header>
		<span class="tags">
			<!-- No "Any job" badge on a card for every job, and "Draft to check" only for the people
			     who write the cards (and the editor's preview): flow audit 2026-12-11. -->
			{#if card.job}<Badge tone={card.job} dot>{jobWords(card.job)}</Badge>{/if}
			{#if card.draft && (!ontry || can(page.data.myRoles, 'panic.edit'))}
				<StatusChip state="state-draft-to-check" />
			{/if}
			<!-- Only on the card people read: not the editor's own preview (no ontry), and not the live
			     sheet, where a leader mid-service must never be a tap away from leaving the run. -->
			{#if ontry && !mapInNewTab && can(page.data.myRoles, 'panic.edit')}
				<span class="edit">
					<Button
						variant="secondary"
						size="sm"
						icon="edit"
						href={withFrom(`/admin/panic/${card.slug}`, page.url.pathname + page.url.search)}
					>
						Edit this card
					</Button>
				</span>
			{/if}
		</span>
		<svelte:element this={`h${level}`} class="symptom" id={headingId} tabindex="-1">
			{card.title}
		</svelte:element>
	</header>

	{#if ontry}<p class="how">Tap a step when you have tried it.</p>{/if}
	<ol class="steps">
		{#each card.tries as t, i (i)}
			{@const done = tried.includes(i + 1)}
			<li class:done data-find="step-{i + 1}">
				{#if ontry}
					<button type="button" class="step" aria-pressed={done} onclick={() => ontry(i + 1)}>
						<span class="num" aria-hidden="true">
							{#if done}<Icon name="check" size={22} stroke={3} />{:else}{i + 1}{/if}
						</span>
						<span class="words">{t.text}</span>
						<span class="tag">{done ? 'Tried' : 'Tap when tried'}</span>
					</button>
				{:else}
					<span class="step">
						<span class="num" aria-hidden="true">{i + 1}</span>
						<span class="words">{t.text}</span>
					</span>
				{/if}
				{#if t.guide}
					<a class="guide" href="/wiki/{t.guide.slug}">
						<Icon name="book" size={18} />Guide: {t.guide.title}
					</a>
				{/if}
			</li>
		{/each}
	</ol>

	<div class="after">
		<div class="box grab" class:named={!!who}>
			<Icon name="team" size={26} />
			<p><strong>Who to grab</strong><TermText pieces={after[0]} /></p>
			{#if who}<div class="names">{@render who()}</div>{/if}
		</div>
		<div class="box fall">
			<Icon name="alert" size={26} />
			<p><strong>If all else fails</strong><TermText pieces={after[1]} /></p>
		</div>
	</div>

	{#if card.docs?.length}
		<ul class="gear" aria-label="Documents on this card">
			{#each card.docs as d (d.id)}
				<li>
					<a href="/wiki/library/{d.id}">
						<Icon name="note" size={18} />
						<span class="gname">{d.title}{d.old ? ' (not current)' : ''}</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}

	{#if card.gear.length}
		<ul class="gear" aria-label="Gear on this card">
			{#each card.gear as g (g.id)}
				<li>
					<a href="/my/gear/{g.id}">
						<span class="gname">{g.name}{g.room ? `, ${g.room}` : ''}</span>
						<GearState state={g.state} />
					</a>
					{#if g.map}<a
							class="onmap"
							href={g.map}
							target={mapInNewTab ? '_blank' : undefined}
							rel={mapInNewTab ? 'noopener' : undefined}
						>
							Show on the map
						</a>{/if}
				</li>
			{/each}
		</ul>
	{/if}
</article>

<style>
	.pc {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	header {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding-left: var(--s-4);
		border-left: 6px solid var(--jobc);
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.edit {
		margin-inline-start: auto;
	}
	.symptom {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.symptom:focus {
		outline: none;
	}
	.how {
		display: none;
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.steps,
	.gear {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.step {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		width: 100%;
		min-height: calc(var(--btn-h-lg) + var(--s-4));
		padding: var(--s-3) var(--s-4);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--ring-2);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		text-align: left;
		transition:
			background-color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out),
			transform var(--dur-1) var(--press);
	}
	button.step {
		cursor: pointer;
	}
	button.step:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.num {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 50%;
		background: var(--accbg);
		color: var(--acc);
		font-variant-numeric: tabular-nums;
		font-weight: var(--w-bold);
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.words {
		flex: 1;
		min-width: 0;
	}
	.tag {
		flex: none;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--ink3);
	}
	.done .step {
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	.done .num {
		background: var(--acc);
		color: var(--sf);
	}
	.done .tag {
		color: var(--acc);
	}
	.guide {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-4);
		font-weight: var(--w-semi);
	}
	.after {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: var(--s-3);
	}
	.box {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		padding: var(--s-4);
		border-radius: var(--r-sm);
		font-size: var(--t-md);
		line-height: var(--lh-body);
	}
	.box > :global(svg) {
		flex: none;
	}
	.box p {
		margin: 0;
		min-width: 0;
	}
	.box strong {
		display: block;
		font-size: var(--t-sm);
	}
	.grab {
		background: var(--accbg);
	}
	.named {
		flex-wrap: wrap;
	}
	.named p {
		flex: 1;
	}
	.names {
		flex: 1 0 100%;
		min-width: 0;
	}
	.grab > :global(svg) {
		color: var(--acc);
	}
	.fall {
		background: var(--warnbg);
	}
	.fall :global(svg) {
		color: var(--warn);
	}
	.gear {
		flex-direction: row;
		flex-wrap: wrap;
	}
	.gear a {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: var(--s-1) var(--s-2) var(--s-1) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink);
		text-decoration: none;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	@media (max-width: 479.98px) {
		.how {
			display: block;
		}
		.step {
			gap: var(--s-3);
			padding-inline: var(--s-3);
			font-size: var(--t-md);
		}
		.num {
			width: 2.25rem;
			height: 2.25rem;
		}
		/* The tick and the colour show it; the button still says pressed to a screen reader. */
		.tag {
			display: none;
		}
		.symptom {
			font-size: var(--t-xl, var(--t-2xl));
		}
	}
</style>
