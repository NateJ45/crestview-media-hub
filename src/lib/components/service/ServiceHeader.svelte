<script lang="ts">
	// The service page's header (DESIGN.md "Service page"): back to Services, the day and date, then one
	// line with the arrows to the neighbouring service dates, the date button (a calendar of service
	// dates) and the day's own words, then Your day (`YourDay`: am I on, when, and the answer). One
	// Actions menu at the right holds what this person can do to the page. The arrows
	// keep the view you are on; at either end the arrow is disabled and stays where it is, and the
	// left and right keys work while an arrow has focus. Never a swipe alone.
	import { goto } from '$app/navigation';
	import { Button, Menu, PageHeader } from '#lib/components/ui/index.js';
	import DateButton from './DateButton.svelte';
	import YourDay from './YourDay.svelte';
	import HereStrip from './HereStrip.svelte';
	import type { YourPart } from '#lib/your-part.js';
	import Icon from '#lib/components/Icon.svelte';
	import {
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
		part,
		lost = false,
		actions,
		onpart
	}: {
		header: ServiceHeader;
		today: string;
		back: { href: string; label: string } | null;
		tab: ServiceTab;
		/** The live page, when there is one to go to. */
		live?: LiveLink | null;
		/** The person's own part for the date (null: not in yet, or it could not be read). */
		part: YourPart | null;
		/** It did not come. */
		lost?: boolean;
		/** What this person can do to the page, in the one Actions menu. */
		actions: { label: string; onselect?: () => void; href?: string }[];
		/** Opens "Your part" in the page's panel; with a key, on that "I can't make it" form. */
		onpart: (cant?: string) => void;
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
						<span
							class="arrow off"
							role="link"
							aria-disabled="true"
							aria-label="No earlier service day"
						>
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
						<span
							class="arrow off"
							role="link"
							aria-disabled="true"
							aria-label="No later service day"
						>
							<Icon name="chevron" size={18} />
						</span>
					{/if}
				</div>
				{#if header.days.length}
					<DateButton date={header.date} {today} days={header.days} {hrefFor} />
				{/if}
				{#if header.line}<p class="line">{header.line}</p>{/if}
			</div>
			<YourDay {header} {today} {part} {lost} {onpart} />
			{#if part}<HereStrip {part} />{/if}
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
</style>
