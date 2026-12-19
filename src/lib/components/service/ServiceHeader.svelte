<script lang="ts">
	// The service page's header (docs/SERVICE-PAGE-PLAN.md section 2 "Header"), on the branded band
	// (DESIGN.md "The branded band"): back to Services, the day and date, the arrows to the
	// neighbouring service dates with the day's own words, the You chip (job, time, answer in words,
	// the job's colour down its edge), then the tabs under the band. The arrows keep the tab you are
	// on; at either end the arrow is disabled and stays where it is, and the left and right keys work
	// while an arrow has focus. Never a swipe alone.
	import { goto } from '$app/navigation';
	import {
		BrandBand,
		Button,
		PageHeader,
		Sheet,
		StatusChip,
		Tabs
	} from '#lib/components/ui/index.js';
	import YourPartView from './YourPart.svelte';
	import type { YourPart } from '#lib/your-part.js';
	import Icon from '#lib/components/Icon.svelte';
	import {
		answerWords,
		dayShort,
		servicePath,
		type LiveLink,
		type ServiceHeader,
		type ServiceTab
	} from '#lib/service-page.js';

	let {
		header,
		back,
		tabList,
		tab,
		live = null,
		yours
	}: {
		header: ServiceHeader;
		back: { href: string; label: string } | null;
		tabList: { id: ServiceTab; label: string }[];
		tab: ServiceTab;
		/** The live page, when there is one to go to. */
		live?: LiveLink | null;
		/** The person's own part for the date, streamed (null: nothing to show). */
		yours: Promise<YourPart | null>;
	} = $props();

	// The You chip opens "Your part": a sheet (beside the page from 1024px). It opens only when
	// tapped, and grows out of the chip that opened it.
	let partOpen = $state(false);
	let opener = $state<HTMLElement | null>(null);
	const openPart = (e: MouseEvent) => {
		opener = e.currentTarget as HTMLElement;
		partOpen = true;
	};

	const hrefFor = (date: string) => servicePath(date, tab);
	function keys(e: KeyboardEvent) {
		if (e.key === 'ArrowLeft' && header.prev) {
			e.preventDefault();
			goto(hrefFor(header.prev), { reset: false });
		} else if (e.key === 'ArrowRight' && header.next) {
			e.preventDefault();
			goto(hrefFor(header.next), { reset: false });
		}
	}
</script>

{#snippet liveAction()}
	{#if live}<Button variant="secondary" size="sm" href={live.href}>{live.words}</Button>{/if}
{/snippet}

<BrandBand>
	<PageHeader
		title={header.title}
		back={back ?? undefined}
		sem={null}
		phoneMenu={live ? [{ label: live.words, href: live.href }] : undefined}
		actions={live ? liveAction : undefined}
	>
		{#snippet below()}
			<div class="stack">
				<div class="strip">
					<div class="arrows" role="group" aria-label="Other service days">
						{#if header.prev}
							<a
								class="arrow"
								href={hrefFor(header.prev)}
								aria-label="Previous service day, {dayShort(header.prev)}"
								onkeydown={keys}
							>
								<span class="flip"><Icon name="chevron" size={18} /></span>
							</a>
						{:else}
							<span class="arrow off" aria-disabled="true" aria-label="No earlier service day">
								<span class="flip"><Icon name="chevron" size={18} /></span>
							</span>
						{/if}
						{#if header.next}
							<a
								class="arrow"
								href={hrefFor(header.next)}
								aria-label="Next service day, {dayShort(header.next)}"
								onkeydown={keys}
							>
								<Icon name="chevron" size={18} />
							</a>
						{:else}
							<span class="arrow off" aria-disabled="true" aria-label="No later service day">
								<Icon name="chevron" size={18} />
							</span>
						{/if}
					</div>
					{#if header.line}<p class="line">{header.line}</p>{/if}
					{#if header.you.length}
						<ul class="you" aria-label="Your part on this day">
							{#each header.you as c (c.job + c.service)}
								<li style:--tone={c.tone ? `var(--${c.tone})` : undefined}>
									<button type="button" class="chip" aria-haspopup="dialog" onclick={openPart}>
										<span class="who">
											You: {c.job}{c.time ? `, ${c.time}` : ''}
										</span>
										<StatusChip
											state={c.answer === 'yes' ? 'state-confirmed' : 'state-not-yet'}
											label={answerWords(c.answer)}
											variant="text"
										/>
									</button>
								</li>
							{/each}
							{#if header.youMore}
								<li class="more">
									<button type="button" class="link" onclick={openPart}>
										and {header.youMore} more
									</button>
								</li>
							{/if}
						</ul>
					{:else}
						{#await yours then y}
							{#if y && (y.seats.length || y.choir)}
								<button type="button" class="chip alone" aria-haspopup="dialog" onclick={openPart}>
									<span class="who">Your part</span>
								</button>
							{/if}
						{/await}
					{/if}
				</div>
				{#if !header.you.length && header.nextOn}
					<p class="next-on">
						You are next on <a href={servicePath(header.nextOn)}>{dayShort(header.nextOn)}</a>
					</p>
				{/if}
				{#await yours then y}
					{#if y}<YourPartView part={y} strip />{/if}
				{/await}
			</div>
		{/snippet}
	</PageHeader>
</BrandBand>
{#if tabList.length > 1}
	<Tabs
		label="This service day"
		stay
		items={tabList.map((t) => ({ href: servicePath(header.date, t.id), label: t.label }))}
		current={servicePath(header.date, tab)}
	/>
{/if}

<Sheet
	bind:open={partOpen}
	title="Your part"
	subtitle={dayShort(header.date)}
	side="right"
	veil="light"
	from={opener}
	closeLabel="Done"
>
	{#await yours}
		<p class="quiet">Loading your part.</p>
	{:then y}
		{#if y}<YourPartView part={y} />{:else}<p class="quiet">
				Your part could not be loaded. Try again in a moment.
			</p>{/if}
	{/await}
</Sheet>

<style>
	.stack {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		min-width: 0;
	}
	.arrows {
		display: flex;
		gap: var(--s-1);
		flex: none;
	}
	.arrow {
		display: inline-grid;
		place-items: center;
		min-width: var(--btn-h);
		min-height: var(--btn-h);
		border-radius: var(--r-sm);
		color: var(--ink);
		box-shadow: var(--ring-firm);
		text-decoration: none;
		transition:
			background-color var(--dur-1),
			box-shadow var(--dur-1);
	}
	a.arrow:hover {
		background: var(--sf2);
	}
	a.arrow:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.arrow.off {
		color: var(--ink3);
		opacity: 0.5;
	}
	.flip {
		display: inline-grid;
		transform: scaleX(-1);
	}
	@media (pointer: coarse) {
		.arrow {
			min-width: var(--btn-h-lg);
			min-height: var(--btn-h-lg);
		}
	}
	.line {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-base);
		line-height: var(--lh-snug);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	/* The words and the chip share the line from 640px; on a phone the chip drops under the arrows. */
	@media (max-width: 639.98px) {
		.you {
			flex-basis: 100%;
		}
	}
	.you {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.chip {
		appearance: none;
		border: 0;
		font: inherit;
		color: inherit;
		cursor: pointer;
		text-align: start;
		display: inline-flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		min-height: var(--btn-h);
		padding: var(--s-1) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf);
		/* The job's colour, lightened so it reads on the navy. */
		--chip-edge: color-mix(in srgb, var(--tone, var(--ln2)) 55%, var(--brand-band-ink));
		box-shadow:
			var(--ring),
			inset 3px 0 0 var(--chip-edge);
	}
	/* On a phone every chip is two lines (words, then the answer) at the full width, so two jobs
	   never wrap differently. */
	@media (max-width: 479.98px) {
		.you li {
			flex: 1 1 100%;
		}
		.chip {
			display: grid;
			gap: 0;
			width: 100%;
		}
	}
	.who {
		font-weight: var(--w-semi);
		font-size: var(--t-sm);
	}
	.link {
		appearance: none;
		border: 0;
		background: none;
		padding: var(--s-2) 0;
		font: inherit;
		color: var(--acc);
		text-decoration: underline;
		cursor: pointer;
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.chip:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.more {
		align-self: center;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.next-on {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
