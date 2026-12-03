<script lang="ts">
	// Watch: one row per service with its lamp. Live only inside the service window, from
	// the church clock (src/lib/service-status.ts); it cannot see the stream itself, so the
	// words say "should be on air".
	import { onMount } from 'svelte';
	import StatusLamp from '#lib/components/ui/StatusLamp.svelte';
	import type { Service } from '#lib/content/hub.js';
	import { withAmPm } from '#lib/team.js';
	import {
		LIVE_MINUTES,
		churchClock,
		inWords,
		lampFor,
		serviceMinutes,
		serviceStatus
	} from '#lib/service-status.js';

	let { day }: { day: { isoDate: string; date: string; services: Service[] } } = $props();

	let now = $state(new Date());
	onMount(() => {
		now = new Date();
		const t = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(t);
	});

	const status = $derived(serviceStatus(now, day));
	const ordered = $derived(
		[...day.services].sort((a, b) => serviceMinutes(a.time) - serviceMinutes(b.time))
	);

	const offLine = $derived.by(() => {
		const first = ordered[0];
		if (status.days > 0 && first) {
			const when = status.days === 1 ? 'tomorrow' : `Sunday ${day.date}`;
			return `Next service ${when} at ${withAmPm(first.time)}.`;
		}
		return "Today's services have finished. Watch them again from past services.";
	});

	function line(s: Service): string {
		const lamp = lampFor(status, s);
		if (lamp === 'live') return `Started at ${withAmPm(s.time)}. It should be on air now.`;
		if (lamp === 'next') return `Starts in ${inWords(status.minutes)}, here on this page.`;
		if (status.days > 0) {
			const when = status.days === 1 ? 'tomorrow' : `Sunday ${day.date}`;
			return `Next on ${when} at ${withAmPm(s.time)}.`;
		}
		if (status.days === 0 && churchClock(now).minutes >= serviceMinutes(s.time) + LIVE_MINUTES)
			return 'Finished. Watch it again from past services.';
		return `Today at ${withAmPm(s.time)}.`;
	}
</script>

<section class="onair" aria-label="On air today">
	{#if status.state === 'off'}
		<!-- Nothing lit: one quiet line, so the player stays on the first screen. -->
		<p class="quiet-row">
			<StatusLamp state="off" />
			<span class="line">{offLine}</span>
		</p>
	{:else}
		<ul>
			{#each ordered as s (s.name)}
				{@const lamp = lampFor(status, s)}
				<li class:lit={lamp !== 'off'}>
					<StatusLamp state={lamp} />
					<div class="what">
						<strong>{s.name} <span class="time">{withAmPm(s.time)}</span></strong>
						<span class="line">{line(s)}</span>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.quiet-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--pub-grid-gap);
	}
	@media (min-width: 720px) {
		ul {
			grid-template-columns: 1fr 1fr;
		}
	}
	li {
		display: flex;
		align-items: flex-start;
		gap: var(--s-4);
		padding: var(--pub-card-pad);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-1);
		transition: box-shadow var(--dur-2) var(--ease-out);
	}
	li.lit {
		box-shadow: var(--e-2);
	}
	li :global(.lamp) {
		margin-top: var(--s-h);
	}
	.what {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	strong {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	.time {
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.line {
		color: var(--ink2);
	}
</style>
