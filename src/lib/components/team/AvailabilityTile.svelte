<script lang="ts">
	// One Sunday in the availability picker: the whole tile is the checkbox, so it is one big
	// target and still a real control. A day you are on points to "I can't make it" instead.
	import Icon from '#lib/components/Icon.svelte';
	import { dateTile, longDate } from '#lib/team.js';

	type Tile = {
		date: string;
		state: 'free' | 'on' | 'away';
		note?: string;
		jobs?: string;
		rowId: string;
		week?: string;
	};

	let {
		tile,
		on,
		marked,
		sent,
		never,
		ontoggle,
		hub = false,
		back = false,
		onback
	}: {
		tile: Tile;
		/** Saving is switched on. */
		on: boolean;
		marked: boolean;
		sent: boolean;
		/** The weeks of the month this person asked never to serve. */
		never: boolean;
		ontoggle: () => void;
		/** Away dates are held in the hub (AWAY_HUB): an away day can be taken back here. */
		hub?: boolean;
		/** Picked to take back, not saved yet. */
		back?: boolean;
		onback?: () => void;
	} = $props();

	const d = $derived(dateTile(tile.date));
	const canBack = $derived(hub && tile.state === 'away');
	const fixed = $derived(canBack ? false : tile.state !== 'free' || !on || sent);
</script>

<label
	class="tile"
	class:marked={marked || sent}
	class:away={tile.state === 'away' && !back}
	class:mine={tile.state === 'on'}
	class:fixed
>
	{#if canBack}
		<input
			type="checkbox"
			name="back"
			value={tile.date}
			checked={back}
			onchange={onback}
			aria-label="Take back away on {longDate(tile.date)}"
		/>
	{:else if tile.state === 'free' && on && !sent}
		<input
			type="checkbox"
			name="away"
			value={tile.date}
			checked={marked}
			onchange={ontoggle}
			aria-label="Can't do {longDate(tile.date)}"
		/>
	{/if}
	<span class="date">
		<small>{d.month}</small>
		<strong>{d.day}</strong>
		<span class="tick" aria-hidden="true"><Icon name="check" size={14} stroke={3} /></span>
	</span>
	<span class="what">
		<span class="note" class:plain={!tile.note}>{tile.note || d.weekday}</span>
		<span class="state">
			{#if tile.state === 'on'}
				<Icon name="calendar" size={18} /> You're on
			{:else if tile.state === 'away' && back}
				<Icon name="check" size={18} /> Free again
			{:else if tile.state === 'away'}
				<Icon name="close" size={18} /> Away
			{:else if sent}
				<Icon name="clock" size={18} /> Sent
			{:else if marked}
				<Icon name="close" size={18} /> Can't do
			{:else if on}
				<Icon name="check" size={18} /> Free
			{:else}
				<Icon name="check" size={18} /> Not marked
			{/if}
		</span>
		{#if tile.state === 'on'}
			<span class="jobs">{tile.jobs}</span>
			<a href="/my/cant-make-it?id={encodeURIComponent(tile.rowId)}">I can't make it</a>
		{:else if never}
			<span class="jobs">A {tile.week} Sunday: you asked not to</span>
		{/if}
	</span>
</label>

<style>
	.tile {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		width: 100%;
		height: 100%;
		min-height: 8rem;
		padding: var(--s-3);
		border: 2px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		cursor: pointer;
		transition:
			background-color var(--dur-2) var(--press),
			border-color var(--dur-2) var(--press),
			transform var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.tile:not(.fixed):hover {
			border-color: var(--ln2);
		}
	}
	.tile:not(.fixed):active {
		transform: scale(0.98);
	}
	.tile:focus-within {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.tile.fixed {
		cursor: default;
	}
	.tile.marked,
	.tile.away {
		border-color: var(--warn);
		background: var(--warnbg);
	}
	.tile.mine {
		border-color: var(--acc);
		background: var(--accbg);
	}
	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.date {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		font-variant-numeric: tabular-nums;
	}
	/* The corner mark that says "this one is in your save": shown on a tile picked and not
	   saved yet, so a pick reads at a glance across the calendar. */
	.tick {
		display: none;
		place-items: center;
		width: var(--s-5);
		height: var(--s-5);
		margin-inline-start: auto;
		align-self: center;
		border-radius: var(--r-pill);
		background: var(--ink);
		color: var(--sf);
	}
	.tile:has(input:checked) .tick {
		display: grid;
	}
	/* On a phone a Sunday is a row: the date, then the words, the tick at the right edge. */
	@media (max-width: 639.98px) {
		.tile {
			flex-direction: row;
			align-items: center;
			gap: var(--s-3);
			min-height: calc(var(--tap) + var(--s-4));
			padding: var(--s-2) var(--s-3);
		}
		.date {
			flex: none;
			flex-direction: column;
			align-items: center;
			gap: 0;
			width: var(--s-10);
		}
		.what {
			flex: 1;
			order: 1;
		}
		.tick {
			order: 2;
		}
		/* "Sunday" says nothing the list has not: only a special day keeps its words. */
		.plain {
			display: none;
		}
	}
	.date small {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
		text-transform: uppercase;
	}
	.date strong {
		font-size: var(--t-xl);
		line-height: var(--lh-none);
	}
	.what {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		min-width: 0;
	}
	.note,
	.jobs {
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	.state {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		font-weight: var(--w-bold);
	}
	.what a {
		position: relative;
		font-size: var(--t-sm);
		min-height: var(--tap);
		display: inline-flex;
		align-items: center;
	}
	@media (prefers-reduced-motion: reduce) {
		.tile {
			transition: none;
		}
	}
</style>
