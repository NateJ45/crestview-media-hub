<script lang="ts">
	// The service page's header (DESIGN.md "Service page"): back to Services, the day and date, then one
	// line with the arrows to the neighbouring service dates, the date button (a calendar of service
	// dates), the day's own words and the You chip (job, time, answer in words, the job's colour down
	// its edge). One Actions menu at the right holds what this person can do to the page. The arrows
	// keep the view you are on; at either end the arrow is disabled and stays where it is, and the
	// left and right keys work while an arrow has focus. Never a swipe alone.
	import { goto } from '$app/navigation';
	import { Button, Menu, PageHeader, StatusChip } from '#lib/components/ui/index.js';
	import DateButton from './DateButton.svelte';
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
		today,
		back,
		tab,
		live = null,
		yours,
		actions,
		onpart
	}: {
		header: ServiceHeader;
		today: string;
		back: { href: string; label: string } | null;
		tab: ServiceTab;
		/** The live page, when there is one to go to. */
		live?: LiveLink | null;
		/** The person's own part for the date, streamed (null: nothing to show). */
		yours: Promise<YourPart | null>;
		/** What this person can do to the page, in the one Actions menu. */
		actions: { label: string; onselect?: () => void; href?: string }[];
		/** Opens "Your part" in the page's panel. */
		onpart: () => void;
	} = $props();

	/** Every team across the weeks, from this date: beside Actions, and in the phone's menu. */
	const weeks = $derived(`/my/schedule?view=weeks&date=${header.date}`);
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

{#snippet wide()}
	<Button variant="quiet" size="sm" href={weeks}>Many weeks</Button>
	{#if live}<Button variant="secondary" size="sm" href={live.href}>{live.words}</Button>{/if}
	{#if actions.length}<Menu label="Actions" items={actions} />{/if}
{/snippet}

<PageHeader
	title={header.title}
	back={back ?? undefined}
	sem={null}
	phoneMenu={[
		...(live ? [{ label: live.words, href: live.href }] : []),
		...actions,
		{ label: 'Many weeks', href: weeks }
	]}
	actions={wide}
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
				{#if header.days.length}
					<DateButton date={header.date} {today} days={header.days} {hrefFor} />
				{/if}
				{#if header.line}<p class="line">{header.line}</p>{/if}
				{#if header.you.length}
					<ul class="you" aria-label="Your part on this day">
						{#each header.you as c (c.job + c.service)}
							<li style:--tone={c.tone ? `var(--${c.tone})` : undefined}>
								<button type="button" class="chip" aria-haspopup="dialog" onclick={onpart}>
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
								<button type="button" class="link" onclick={onpart}>
									and {header.youMore} more
								</button>
							</li>
						{/if}
					</ul>
				{:else}
					{#await yours then y}
						{#if y && (y.seats.length || y.choir)}
							<button type="button" class="chip alone" aria-haspopup="dialog" onclick={onpart}>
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
		box-shadow:
			var(--ring),
			inset 3px 0 0 var(--tone, var(--ln2));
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
