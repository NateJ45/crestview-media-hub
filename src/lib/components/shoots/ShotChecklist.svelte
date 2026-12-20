<script lang="ts">
	// A shoot's shot list with the crew's shared ticks, ready to use: the one thing the shoot board,
	// the service page and My Schedule all draw (docs/DESIGN.md "Shot lists"). `ShotList` draws the
	// list; this posts a tick to the shoot board's own `?/tick` (the person is always the one signed
	// in, and the hub checks they hold a live spot), shows it at once, keeps the clock that lights
	// "Now", and on the day reads the page again each minute so a crew sees each other's ticks.
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { postAction } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import ShotList from './ShotList.svelte';
	import { shownTicks } from './shot-marks.js';

	let {
		id,
		brief,
		today = false,
		job = null,
		ticks,
		canTick = false,
		label
	}: {
		/** The shoot. */
		id: string;
		brief: string;
		/** The shoot is today: lights the section the clock is in. */
		today?: boolean;
		job?: 'photo' | 'video' | null;
		/** Omit for a list with no ticks (a past shoot). */
		ticks?: Record<string, { who: string; mine: boolean }>;
		/** The viewer holds a live spot on the shoot. */
		canTick?: boolean;
		label?: string;
	} = $props();

	const marks = new Overlay<boolean>();
	const shown = $derived(ticks ? shownTicks(ticks, marks, `${id}|`) : undefined);
	function tick(key: string, on: boolean) {
		const shoot = id;
		void marks.run(`${shoot}|${key}`, on, () =>
			postAction(`/my/shoots?/tick&id=${encodeURIComponent(shoot)}`, { key, on: on ? '1' : '0' })
		);
	}

	const hhmm = () => {
		const d = new Date();
		return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
	};
	let clock = $state(hhmm());
	onMount(() => {
		const t = setInterval(() => {
			clock = hhmm();
			if (today && canTick && document.visibilityState === 'visible')
				void invalidate('rota:data').catch(() => {});
		}, 60_000);
		return () => clearInterval(t);
	});
</script>

<ShotList {brief} {job} ticks={shown} {canTick} onTick={tick} now={today ? clock : null} {label} />
