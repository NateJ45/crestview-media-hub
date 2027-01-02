<script lang="ts">
	// The next date the person is on, as the lead card of home (docs/REFERENCE.md "Home"): the date,
	// the job, the service and time, when to be there, who else is on, and the two things they may
	// want next: open that service's page, or say they can't make it (the leaders' form that already
	// exists, never a new write). Only drawn for a date they said yes to. On the day itself
	// "Something's wrong?" stands beside "Open this service": five minutes before a service nobody
	// should have to look for it. The one card that wears the branded band (DESIGN.md "The branded band").
	import Icon from '#lib/components/Icon.svelte';
	import { BrandBand, Button } from '#lib/components/ui/index.js';
	import type { HomeStart } from '#lib/home/home-cards.js';
	import {
		cardDate,
		dateHref,
		musicAt,
		shootsAt,
		type ComingRow,
		type HomeShoot
	} from '#lib/home/my-home.js';
	import { dayDate } from '#lib/team.js';

	let {
		row,
		music = 0,
		shoots = [],
		oncant,
		onemail,
		help = false,
		start = null
	}: {
		row: ComingRow;
		/** How many charts, recordings and links are on it, when they sing or play that day. */
		music?: number;
		/** The shoots they have a spot on that day. */
		shoots?: HomeShoot[];
		oncant?: (cardId: string) => void;
		/** Opens "Email my leader" on this date. */
		onemail?: (date: string) => void;
		/** It is today and they may open the help cards: "Something's wrong?" is one press away. */
		help?: boolean;
		/** They are not trained on this job yet: its path, as one line ("Start here"). */
		start?: HomeStart | null;
	} = $props();
	const uid = $props.id();
</script>

<BrandBand>
	<section class="lead" aria-labelledby="next-{uid}">
		<h2 id="next-{uid}" class="label">You are next on</h2>
		<h3 class="date">
			{cardDate(row.date)}<span class="visually-hidden"> ({dayDate(row.date)})</span>
		</h3>
		<p class="job">{row.title}</p>
		{#if row.sub}<p class="sub">{row.sub}</p>{/if}
		{#if row.arrive}<p class="sub">Be there by {row.arrive}</p>{/if}
		{#each shoots as s (s.id)}
			<p class="sub">
				<a class="shoot" href={shootsAt(row.date)}>Shoot: {s.title}{s.sub ? `, ${s.sub}` : ''}</a>
			</p>
		{/each}
		{#if row.others.length}
			<p class="others"><span class="k">On with you</span> {row.others.join(', ')}</p>
		{/if}
		{#if start}
			<a class="start" href={start.href}>
				<span class="start-w"><b>Start here:</b> {start.text}</span>
				<Icon name="chevron" size={18} />
			</a>
		{/if}
		<div class="btns">
			<Button href={dateHref(row.date)}>Open this service</Button>
			{#if help}<Button variant="secondary" href="/my/help">Something's wrong?</Button>{/if}
			{#if music}
				<Button variant="secondary" href={musicAt(row.date)}>
					Music, {music === 1 ? '1 file' : `${music} files`}
				</Button>
			{/if}
			{#if row.cardId && oncant}
				<Button variant="quiet" onclick={() => oncant(row.cardId!)}>I can't make it</Button>
			{/if}
			{#if onemail}
				<Button variant="quiet" onclick={() => onemail(row.date)}>Email my leader</Button>
			{/if}
		</div>
	</section>
</BrandBand>

<style>
	.lead {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.label {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		color: var(--ink2);
	}
	.date {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		color: var(--ink);
	}
	.job {
		margin: var(--s-2) 0 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.sub,
	.others {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.shoot {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: inherit;
	}
	.others {
		margin-top: var(--s-2);
	}
	.k {
		color: var(--ink2);
		margin-inline-end: var(--s-1);
	}
	/* One pressable line: the job's own path, for somebody still learning it. */
	.start {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--tap);
		margin-top: var(--s-3);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-md);
		background: color-mix(in srgb, var(--ink) 8%, transparent);
		color: var(--ink);
		font-size: var(--t-base);
		text-decoration: none;
	}
	.start:hover {
		background: color-mix(in srgb, var(--ink) 14%, transparent);
	}
	.start-w {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.btns {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1);
		margin-top: var(--s-4);
	}
</style>
