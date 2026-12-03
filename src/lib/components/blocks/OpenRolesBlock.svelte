<script lang="ts">
	// Where we need people: live counts from the rota (per job, never names), bars only when
	// there are gaps. The words come from the block; {job} is the job most in need. Variant "line"
	// draws only one sentence of it: under the Questions heading when it follows a faq (placement
	// 'lead', round 2), else as the eyebrow of the closing band.
	import { fillTokens } from '#lib/blocks/tokens.js';
	import type { LiveData, OpenRolesBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import ProgressBar from '#lib/components/ui/ProgressBar.svelte';
	import InlineText from './InlineText.svelte';

	let {
		block,
		roles,
		bench = [],
		placement = 'band'
	}: {
		block: OpenRolesBlock;
		roles: NonNullable<LiveData['roles']>;
		bench?: NonNullable<LiveData['bench']>;
		/** line variant: 'band' leads into the closing panel (centred); 'lead' sits under the
		 * Questions heading (left, no pull) when PageBlocks hands it to the faq. */
		placement?: 'band' | 'lead';
	} = $props();
	const OPEN_WEEKS = 8;
	const openTotal = $derived(roles.reduce((n, r) => n + r.sundays, 0));
	const busiest = $derived(
		roles.reduce<(typeof roles)[number] | null>(
			(a, r) => (r.sundays > (a?.sundays ?? 0) ? r : a),
			null
		)
	);
	const open = $derived(roles.filter((r) => r.sundays > 0));
	// Every Sunday covered: {job} in the covered words is the job with the fewest trained people
	// (bench depth, counts only), so the line still says where a newcomer is most welcome.
	const thinnest = $derived(
		bench.reduce<(typeof bench)[number] | null>(
			(a, r) => (a === null || r.trained < a.trained ? r : a),
			null
		)
	);
	const coveredWords = $derived(
		fillTokens(block.coveredText, { job: thinnest?.job ?? 'every job' })
	);
	const covered = $derived(roles.filter((r) => r.sundays === 0));
</script>

{#if block.variant === 'line'}
	<!-- One quiet sentence, the eyebrow of the dark closing band that follows (no card, no chips). -->
	<section
		class="eyebrow"
		class:lead={placement === 'lead'}
		id={block.id}
		aria-label="Where help is needed"
	>
		<p>
			<span class="eye-dot" aria-hidden="true"></span>
			<span class="eye-words">
				{#if openTotal === 0}
					<InlineText text={coveredWords} />
				{:else if busiest}
					<InlineText text={fillTokens(block.neededText, { job: busiest.job })} />
				{/if}
			</span>
		</p>
	</section>
{:else}
	<div class="roles-wrap {block.span ?? ''}" id={block.id}>
		<Card title={block.title} figure={block.figure} link={block.link ?? undefined}>
			{#if openTotal === 0}
				<p class="roles-lede"><InlineText text={coveredWords} /></p>
				{#if roles.length}
					<ul class="shadow" role="list" aria-label="Pick a job to shadow">
						{#each roles as r (r.key)}
							<li>
								<a href="/try?job={r.key}" style:--tone="var(--{r.key})">
									<span class="dot" aria-hidden="true"></span>
									<span class="shadow-words">Shadow <strong>{r.job}</strong></span>
								</a>
							</li>
						{/each}
					</ul>
				{/if}
			{:else}
				{#if busiest}
					<p class="roles-lede">
						<InlineText text={fillTokens(block.neededText, { job: busiest.job })} />
					</p>
				{/if}
				<div class="roles">
					{#each open as r (r.key)}
						<ProgressBar
							value={r.sundays}
							max={OPEN_WEEKS}
							label={r.job}
							unit="Sundays still need someone"
							tone={r.key}
							status={r.sundays === busiest?.sundays ? 'Most needed' : 'Needed'}
							statusTone="warn"
						/>
					{/each}
				</div>
				{#if covered.length}
					<p class="covered-line">
						Covered for now: {covered.map((r) => r.job).join(', ')}. Newcomers still start there by
						shadowing.
					</p>
				{/if}
			{/if}
			<!-- A text link, not a button: the hero and the closing form carry the strong
	     "Try a Sunday" on the page (one strong call to action per band). -->
			<p class="roles-act">
				<a class="roles-link" href={block.button.href}>
					{block.button.label}<Icon name="arrow-right" size={18} />
				</a>
			</p>
		</Card>
	</div>
{/if}

<style>
	/* Variant line: the lead-in to the dark closing panel. One centred, larger sentence with a
	   small live dot (a slow pulse only when motion is allowed). No card, no button. */
	.eyebrow {
		max-width: 34em;
		margin-inline: auto;
		/* It leads into the closing panel: pulled up to it by half a section (--pub-section-tight). */
		margin-bottom: calc(-1 * var(--pub-section-tight));
		text-align: center;
		scroll-margin-top: var(--pub-anchor);
	}
	.eyebrow p {
		display: grid;
		justify-items: center;
		gap: var(--pub-stack-1);
		margin: 0;
		font-size: var(--pub-lede);
		font-weight: var(--w-medium);
		line-height: var(--lh-body);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
		color: var(--pub-ink);
	}
	/* Under the Questions heading: left, quieter, no pull into the band below. */
	.eyebrow.lead {
		max-width: 26rem;
		margin: 0;
		text-align: start;
	}
	.eyebrow.lead p {
		grid-template-columns: auto minmax(0, 1fr);
		justify-items: start;
		align-items: baseline;
		column-gap: var(--s-3);
		font-size: var(--t-md);
		color: var(--pub-quiet);
		text-wrap: pretty;
	}
	.eyebrow.lead :global(strong) {
		color: var(--pub-ink);
	}
	.eyebrow.lead .eye-dot {
		top: -1px;
	}
	.eyebrow :global(strong) {
		font-weight: var(--w-semi);
	}
	.eye-dot {
		position: relative;
		width: 10px;
		height: 10px;
		border-radius: var(--r-pill);
		background: var(--pub-accent);
	}
	@media (prefers-reduced-motion: no-preference) {
		.eye-dot::after {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: inherit;
			background: var(--pub-accent);
			animation: eye-pulse 2.8s var(--ease-out) infinite;
		}
	}
	@keyframes eye-pulse {
		from {
			opacity: 0.5;
			transform: scale(1);
		}
		to {
			opacity: 0;
			transform: scale(2.6);
		}
	}
	.eye-words {
		min-width: 0;
	}
	.roles-wrap {
		display: grid;
		scroll-margin-top: var(--pub-anchor);
	}
	/* ---------- Where we need people ---------- */
	.roles {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.roles-lede {
		font-size: var(--t-md);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.roles-lede :global(strong) {
		color: var(--ink);
	}
	.roles-act {
		margin-top: auto;
		padding-top: var(--s-2);
	}
	.roles-link {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		font-weight: var(--w-bold);
		color: var(--acc);
		text-underline-offset: 3px;
	}
	.roles-link :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) {
		.roles-link:hover :global(svg) {
			transform: translateX(2px);
		}
	}
	/* Every job covered: an invitation, never a wall of green ticks. Neutral chips with a job
	   colour dot beside each label. */
	.shadow {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr));
		gap: var(--s-2);
	}
	.shadow a {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: max(48px, var(--tap));
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--bg);
		box-shadow: 0 0 0 1px var(--ln); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
		color: var(--ink2);
		text-decoration: none;
		line-height: var(--lh-head);
		transition: box-shadow var(--dur-1) var(--press);
	}
	.shadow a:hover {
		box-shadow: 0 0 0 2px var(--tone); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
	}
	.shadow a:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.shadow strong {
		color: var(--ink);
	}
	.dot {
		flex: none;
		width: 12px;
		height: 12px;
		border-radius: var(--r-pill);
		background: var(--tone);
	}
	.shadow-words {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.covered-line {
		margin: 0;
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
</style>
