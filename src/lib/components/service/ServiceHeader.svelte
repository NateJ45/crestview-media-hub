<script lang="ts">
	// The service page's header (docs/SERVICE-PAGE-PLAN.md section 2 "Header"): back to Schedule,
	// the day and date, the arrows to the neighbouring service dates with the day's own words, the
	// You chip (job, time, answer in words, the job's colour down its edge) and the tabs. The arrows
	// keep the tab you are on; at either end the arrow is disabled and stays where it is, and the
	// left and right keys work while an arrow has focus. Never a swipe alone.
	import { goto } from '$app/navigation';
	import { PageHeader, StatusChip, Tabs } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import {
		answerWords,
		dayShort,
		servicePath,
		type ServiceHeader,
		type ServiceTab
	} from '#lib/service-page.js';

	let {
		header,
		back,
		tabList,
		tab
	}: {
		header: ServiceHeader;
		back: { href: string; label: string } | null;
		tabList: { id: ServiceTab; label: string }[];
		tab: ServiceTab;
	} = $props();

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

<PageHeader
	title={header.title}
	back={back ?? undefined}
	sem={null}
	menu={back ? [{ label: 'Many weeks', href: back.href }] : []}
>
	{#snippet below()}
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
		</div>
		{#if header.you.length}
			<ul class="you" aria-label="Your part on this day">
				{#each header.you as c (c.job + c.service)}
					<li class="chip" style:--tone={c.tone ? `var(--${c.tone})` : undefined}>
						<span class="who">
							You: {c.job}{c.time ? `, ${c.time}` : ''}
						</span>
						<StatusChip
							state={c.answer === 'yes' ? 'state-confirmed' : 'state-not-yet'}
							label={answerWords(c.answer)}
							variant="text"
						/>
					</li>
				{/each}
				{#if header.youMore}<li class="more">and {header.youMore} more</li>{/if}
			</ul>
		{:else if header.nextOn}
			<p class="next-on">
				You are next on <a href={servicePath(header.nextOn)}>{dayShort(header.nextOn)}</a>
			</p>
		{/if}
	{/snippet}
	{#snippet tabs()}
		{#if tabList.length > 1}
			<Tabs
				label="This service day"
				stay
				items={tabList.map((t) => ({ href: servicePath(header.date, t.id), label: t.label }))}
				current={servicePath(header.date, tab)}
			/>
		{/if}
	{/snippet}
</PageHeader>

<style>
	.strip {
		display: flex;
		align-items: center;
		gap: var(--s-3);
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
	.you {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin: var(--s-3) 0 0;
		padding: 0;
		list-style: none;
	}
	.chip {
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
	.who {
		font-weight: var(--w-semi);
		font-size: var(--t-sm);
	}
	.more {
		align-self: center;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.next-on {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
