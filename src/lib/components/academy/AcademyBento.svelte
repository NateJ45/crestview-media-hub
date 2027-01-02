<script lang="ts" module>
	import type { SketchName } from '#lib/sketches.js';

	export interface Lead {
		heading: string;
		/** The course, guide or job the next thing belongs to: the card's caption names it. */
		kicker?: string;
		/** The NEXT THING's own title (the lesson or step), not only its course. */
		title: string;
		note: string;
		bar: { value: number; max: number; label: string; count?: string } | null;
		href: string;
		action: string;
		/** The drawing for what comes next: its job, an open book for a guide, a certificate for the exam. */
		art: SketchName;
		/** Short facts beside the button: "Lesson 2 of 5", "A leader signs this off". */
		facts?: string[];
		/** The way ahead in order: a course's lessons and its exam, or a job's steps. */
		outline?: { title: string; minutes: number; state: 'done' | 'next' | 'todo' }[];
		/** What the list is ("This course" when not said). */
		outlineTitle?: string;
		/** Something else they have on the go, as one quiet link under the button. */
		also?: { text: string; href: string };
		/** The note is the reason this comes first, so a phone never cuts it to one line. */
		whole?: boolean;
	}
</script>

<script lang="ts">
	// The Academy home's lead: the ONE thing to do next (carry on with what you started), its
	// drawing (the job, a book, the certificate), how far along it is in words and segments, one button and the facts
	// beside it. Your own numbers only. docs/DESIGN.md "Academy", "Home".
	import { Bento, BentoTile, Button, ProgressBar, SegMeter, Sketch } from '../ui/index.js';
	import Icon from '../Icon.svelte';

	let {
		lead,
		wash
	}: {
		lead: Lead | null;
		/** The job whose soft colour washes the lead tile (the next step's job). */
		wash?: string;
	} = $props();

	// At most five steps of the outline: one done step before the next one, then what follows.
	const SHOW = 5;
	const steps = $derived.by(() => {
		const all = lead?.outline ?? [];
		if (all.length <= SHOW) return all;
		const at = Math.max(0, all.findIndex((s) => s.state === 'next') - 1);
		const start = Math.min(at, all.length - SHOW);
		return all.slice(start, start + SHOW);
	});
	const hiddenAfter = $derived.by(() => {
		const all = lead?.outline ?? [];
		if (!steps.length) return 0;
		return all.length - all.indexOf(steps[steps.length - 1]) - 1;
	});
</script>

<div class="next">
	<Bento layout="solo" label="Your next step">
		<BentoTile
			area="a"
			surface="lead"
			{wash}
			tour="next-up"
			level={2}
			label={lead
				? lead.kicker
					? `${lead.heading}, ${lead.kicker}`
					: lead.heading
				: "You're up to date"}
		>
			<div class="lead" class:plain={!steps.length}>
				{#if lead}
					<div class="art"><Sketch name={lead.art} size={120} now /></div>
					<div class="words">
						<p class="title">{lead.title}</p>
						{#if lead.note}<p class="sub" class:whole={lead.whole}>{lead.note}</p>{/if}
					</div>
					{#if steps.length}
						<div class="after">
							<p class="after-head">{lead.outlineTitle ?? 'This course'}</p>
							<ol class="after-list">
								{#each steps as a, i (i)}
									<li class="st-{a.state}" aria-current={a.state === 'next' ? 'step' : undefined}>
										<span class="mark" aria-hidden="true">
											{#if a.state === 'done'}<Icon name="check" size={14} stroke={2.4} />{/if}
										</span>
										<span class="a-title">{a.title}</span>
										<span class="a-min">
											{a.state === 'done'
												? 'Done'
												: a.state === 'next'
													? 'Next'
													: a.minutes
														? `${a.minutes} min`
														: ''}
										</span>
									</li>
								{/each}
							</ol>
							{#if hiddenAfter > 0}<p class="a-more">and {hiddenAfter} more</p>{/if}
						</div>
					{/if}
					<div class="foot">
						{#if lead.bar && lead.bar.max <= 8 && !lead.bar.count?.includes('%')}
							<SegMeter value={lead.bar.value} max={lead.bar.max} label={lead.bar.label} />
						{:else if lead.bar}
							<ProgressBar
								value={lead.bar.value}
								max={lead.bar.max}
								label={lead.bar.label}
								count={lead.bar.count}
							/>
						{/if}
						<div class="acts">
							<Button href={lead.href} size="lg" iconEnd="arrow-right">{lead.action}</Button>
							{#if lead.facts?.length}
								<p class="facts">{lead.facts.join(' · ')}</p>
							{/if}
						</div>
						{#if lead.also}
							<p class="also">Or carry on with <a href={lead.also.href}>{lead.also.text}</a></p>
						{/if}
					</div>
				{:else}
					<div class="art"><Sketch name="book" size={120} now /></div>
					<p class="sub words">Nothing waiting for you. Browse a guide whenever you like.</p>
					<div class="acts">
						<Button href="/wiki" iconEnd="arrow-right">Read the guides</Button>
					</div>
				{/if}
			</div>
		</BentoTile>
	</Bento>
</div>

<style>
	/* Beside another card the lead takes the row's height, its words centred. */
	.next,
	.next :global(.box),
	.next :global(.bento) {
		height: 100%;
	}
	/* With something under it in the same column it takes what is left of the height. */
	.next:not(:last-child) {
		flex: 1;
		height: auto;
	}
	.lead {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		flex: 1;
		justify-content: space-between;
	}
	.foot {
		display: grid;
		gap: var(--s-4);
	}
	/* The drawing in the middle of a panel of its own: under the words' height on a wide card,
	   across the top of it (with the words centred under it) on a phone. */
	.art {
		display: grid;
		place-items: center;
		min-width: 0;
	}
	@media (min-width: 640px) {
		.lead {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 30%;
			grid-auto-rows: auto;
			align-content: space-between;
			column-gap: var(--s-6);
		}
		.lead > * {
			grid-column: 1;
		}
		.lead > .foot {
			grid-column: 1 / -1;
		}
		/* With no steps to list, the bar and the button sit under the words, beside the drawing:
		   across the foot of the card they left a hole above them. */
		.plain > .foot {
			grid-column: 1;
		}
		.lead > .art {
			grid-column: 2;
			grid-row: 1 / span 2;
			padding: var(--s-4);
			border-radius: var(--r-sm);
			background: color-mix(in srgb, var(--sf) 70%, transparent);
		}
		/* As big as its panel allows: at 120px it stood lost in the middle of it. */
		.art :global(img) {
			width: clamp(7.5rem, 15vw, 11.5rem);
			height: auto;
		}
	}
	/* The home's one moment: the drawing is drawn in once, left to right, as the card arrives, and
	   tips a little under the pointer. With reduced motion it is simply there. */
	@media (prefers-reduced-motion: no-preference) {
		.art :global(.sketch) {
			animation: draw-in var(--dur-count) var(--ease-in-out) var(--dur-1) backwards;
			transition: transform var(--dur-3) var(--ease-spring);
		}
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.lead:hover .art :global(.sketch) {
			transform: rotate(-3deg) scale(1.06);
		}
	}
	@keyframes draw-in {
		from {
			clip-path: inset(0 100% 0 0);
		}
		to {
			clip-path: inset(0);
		}
	}
	.words {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.title {
		margin: 0;
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		overflow-wrap: anywhere;
	}
	.sub {
		margin: 0;
		max-width: 62ch;
		color: var(--ink2);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-4);
	}
	.facts {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* What else is on the go: one line, never a second button. */
	.also {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.also a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		overflow-wrap: anywhere;
	}
	/* "Still to go": the course's later lessons, quiet, on the title's left edge. */
	.after {
		display: grid;
		gap: var(--s-1);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
		min-width: 0;
	}
	.after-head,
	.a-more {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.after-head {
		font-weight: var(--w-bold);
	}
	.after-list {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
	}
	.after-list li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-1) 0;
		min-width: 0;
	}
	/* Done: a filled tick; next: the accent ring; to do: a quiet ring. Always a word beside it. */
	.mark {
		display: grid;
		place-items: center;
		width: var(--s-5);
		height: var(--s-5);
		border-radius: var(--r-pill);
		border: 2px solid var(--ink3);
		color: var(--btnink);
	}
	.st-done .mark {
		background: var(--btn);
		border-color: var(--btn);
	}
	.st-next .mark {
		border-color: var(--acc);
	}
	.st-next .a-title {
		font-weight: var(--w-bold);
	}
	.st-done .a-title {
		color: var(--ink2);
	}
	.a-title {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.a-min {
		flex: none;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (max-width: 719.98px) {
		.title {
			font-size: var(--t-xl);
		}
	}
	/* Phone: two lines of words at most, and the one button spans the foot of the card. */
	@media (max-width: 639.98px) {
		/* On a phone the card is not stretched beside anything: the outline stays on the course page. */
		.after {
			display: none;
		}
		.words {
			justify-items: center;
			text-align: center;
			text-wrap: balance;
		}
		.sub {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			overflow: hidden;
		}
		.sub.whole {
			display: block;
		}
		.also {
			text-align: center;
		}
		.acts {
			flex-direction: column;
			align-items: stretch;
		}
		.acts :global(.btn),
		.acts :global(a) {
			justify-content: center;
		}
		.facts {
			text-align: center;
		}
	}
</style>
