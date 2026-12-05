<script lang="ts" module>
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
		/** A key in #lib/semantics.ts: the kind of thing (a course, a guide, a path step). */
		sem?: string;
		/** Short facts beside the button: "Lesson 2 of 5", "A leader signs this off". */
		facts?: string[];
	}
</script>

<script lang="ts">
	// The Academy home's lead: the ONE thing to do next (carry on with what you started), its
	// kind as an icon tile, how far along it is in words and segments, one button and the facts
	// beside it. Your own numbers only. docs/DESIGN.md "Academy", "Home".
	import { Bento, BentoTile, Button, IconTile, ProgressBar, SegMeter } from '../ui/index.js';

	let {
		lead,
		wash
	}: {
		lead: Lead | null;
		/** The job whose soft colour washes the lead tile (the next step's job). */
		wash?: string;
	} = $props();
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
			<div class="lead">
				{#if lead}
					<div class="top">
						{#if lead.sem}<span class="tile"><IconTile sem={lead.sem} size="lg" /></span>{/if}
						<div class="words">
							<p class="title">{lead.title}</p>
							{#if lead.note}<p class="sub">{lead.note}</p>{/if}
						</div>
					</div>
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
					</div>
				{:else}
					<p class="sub">Nothing waiting for you. Browse a guide whenever you like.</p>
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
	.top {
		display: flex;
		align-items: flex-start;
		gap: var(--s-4);
		min-width: 0;
	}
	.tile {
		flex: none;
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
	@media (max-width: 719.98px) {
		.title {
			font-size: var(--t-xl);
		}
	}
	/* Phone: one line of words, and the one button spans the foot of the card. */
	@media (max-width: 639.98px) {
		.tile {
			display: none;
		}
		.sub {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 1;
			line-clamp: 1;
			overflow: hidden;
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
