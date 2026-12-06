<script lang="ts">
	// The service clock in the top rail on a service day (docs/DESIGN.md "Console feel"): a small
	// labelled lamp and a readout. Countdown to your call time, then to going live, then "Live" with
	// the minutes in, then "Pack down". Every phase comes from the church clock and the service
	// times (`runClock`), never from the stream. Only Live pulses, gently; off on other days.
	import { onMount } from 'svelte';
	import { ARRIVE_MINUTES } from '#lib/arrival.js';
	import { focusService, runClock, type RunInput } from '#lib/console.js';
	import { LIVE_POLL_MS, liveRailWords, shouldPollLive, type RailLive } from '#lib/top-rail.js';
	import { invalidate } from '$app/navigation';
	import { whenQuiet } from '#lib/quiet.js';
	import { page } from '$app/state';
	import type { JobInfo } from '#lib/team.js';

	let {
		day,
		mine = null,
		live = null,
		href
	}: {
		/** The Sunday the hub shows (page.data.sunday). */
		day: { isoDate: string; services: { name: string; time: string }[] } | null;
		/** The person's first job that Sunday, when they serve: its role and service time. */
		mine?: { role: string; time: string | null } | null;
		/** A live run: while one is on, the clock says so and follows its item, not the schedule. */
		live?: RailLive | null;
		href: string;
	} = $props();

	let now = $state(new Date());
	const run = $derived.by<RunInput | null>(() => {
		if (!day) return null;
		const svc = focusService(day.services, mine?.time);
		if (!svc) return null;
		const arrive = mine ? (ARRIVE_MINUTES[mine.role as JobInfo['role']] ?? 45) : 60;
		return { isoDate: day.isoDate, time: svc.time, arrive };
	});
	const scheduled = $derived(runClock(now, run));
	// The run beats the schedule: two clocks that disagree on the one screen that matters is worse
	// than none. The readout is the run's own item (it changes only when the caller moves).
	const clock = $derived(
		live
			? {
					...scheduled,
					phase: 'live' as const,
					lamp: 'live' as const,
					...liveRailWords(live),
					tick: 'minute' as const
				}
			: scheduled
	);
	const visible = $derived(!!live || (clock.phase !== 'off' && clock.phase !== 'done'));

	// Seconds while a number is changing every second, the half minute otherwise.
	let timer: ReturnType<typeof setInterval> | undefined;
	function schedule(ms: number) {
		clearInterval(timer);
		timer = setInterval(() => (now = new Date()), ms);
	}
	onMount(() => {
		now = new Date();
		return () => clearInterval(timer);
	});
	$effect(() => {
		schedule(clock.tick === 'second' ? 1000 : 30_000);
	});

	// A run can start (or end) while this page is somewhere else: ask the server now and then, on
	// a service day only, and not on the pages that already follow the run over the socket.
	// (A boolean, so the timer is not restarted by the clock's own ticks.)
	const watching = $derived(shouldPollLive(scheduled.phase, live, page.url.pathname));
	$effect(() => {
		if (!watching) return;
		// It re-runs the frame's load, so it waits for a still second and a half: a press that lands
		// on top of it would load the frame and the page together (`whenQuiet`, #lib/quiet.ts).
		let waiting: (() => void) | null = null;
		const look = () => {
			if (document.visibilityState !== 'visible') return;
			waiting?.();
			waiting = whenQuiet(() => void invalidate('live:data'), 1500, LIVE_POLL_MS);
		};
		const poll = setInterval(look, LIVE_POLL_MS);
		// Coming back to the tab asks straight away, so a run that started meanwhile shows.
		document.addEventListener('visibilitychange', look);
		return () => {
			waiting?.();
			clearInterval(poll);
			document.removeEventListener('visibilitychange', look);
		};
	});

	// Words for screen readers change only when the minute does, so nothing chatters.
	let said = $state('');
	$effect(() => {
		said = clock.aria;
	});
</script>

{#if visible}
	<!-- No aria-label: the spoken words are text inside the link, so the name comes from content
	     and axe has no label to compare with the ticking readout (WCAG 2.5.3, label in name). -->
	<a {href} class="clock" data-phase={clock.phase}>
		<span class="visually-hidden">{said}</span>
		<span class="mark" aria-hidden="true"></span>
		<span class="word" aria-hidden="true">{clock.word}</span>
		{#if clock.readout}<span class="num readout" aria-hidden="true">{clock.readout}</span>{/if}
	</a>
{/if}

<style>
	.clock {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: var(--tap);
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		color: var(--r-ink, var(--ink));
		text-decoration: none;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		white-space: nowrap;
		/* A readout window: a quiet well, the same family as the search field. */
		background: var(--r-fill, var(--sf2));
		--mark: #ffffff;
	}
	.clock:hover {
		background: color-mix(in srgb, var(--r-fill, var(--sf2)) 70%, var(--r-ink, var(--ink)) 12%);
	}
	.word {
		opacity: 0.92;
	}
	.num {
		font-size: var(--t-sm);
		min-width: 3ch;
	}
	/* The lamp: shape beside the words, so it never relies on colour. */
	.mark {
		flex: none;
		width: 10px;
		height: 10px;
		background: var(--mark);
	}
	[data-phase='wait'] .mark,
	[data-phase='setup'] .mark {
		width: 0;
		height: 0;
		background: none;
		border-left: 10px solid var(--mark);
		border-top: 6px solid transparent;
		border-bottom: 6px solid transparent;
	}
	[data-phase='live'] .mark {
		border-radius: 50%;
	}
	[data-phase='pack'] .mark {
		border-radius: 50%;
		background: none;
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--mark);
	}
	/* Wide rail: the lamp colours (state, each beside its word). The phone rail is navy, where
	   the lamp stays white and the shape and words carry the state. */
	@media (min-width: 1024px) {
		.clock {
			min-height: var(--btn-h);
			box-shadow: var(--ring-firm);
			background: var(--sf);
		}
		[data-phase='wait'],
		[data-phase='setup'] {
			--mark: var(--next);
		}
		[data-phase='live'] {
			--mark: var(--live);
		}
		[data-phase='pack'] {
			--mark: var(--ink2);
		}
	}
	/* prettier-ignore */
	@media (max-width: 400px) { /* raw-ok: small-phone fix for 320 to 360px (400 for the clock row); the set starts at 480 */
		.clock {
			padding: 0 var(--s-1);
			gap: var(--s-1h);
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		[data-phase='live'] .mark {
			animation: breathe var(--lamp-pulse) ease-in-out infinite;
		}
	}
	@keyframes breathe {
		50% {
			opacity: 0.4;
		}
	}
</style>
