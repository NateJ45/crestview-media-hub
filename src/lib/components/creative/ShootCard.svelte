<script lang="ts">
	// One shoot on the board (DESIGN.md "Shoot board"): the date tile, the title (wrapping, never
	// cut mid-word), the time and place on their own lines of words, the kind, then the spots as
	// a row of faces (first names only, an open ring per free spot) with where it stands in words,
	// and the one action. The whole card opens the details sheet; "Take a spot" sits above that
	// press. A right-click or long press offers the same actions (`use:contextMenu`), never more.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import DateTile from '../team/DateTile.svelte';
	import { Avatar, Badge, StatusChip } from '#lib/components/ui/index.js';
	import { contextMenu, type CtxItem } from '#lib/components/ui/context-menu.svelte.js';
	import { KIND_WORDS, spotsWords, timeWords, type ShootKind } from '#lib/shoots.js';

	type Claim = { who: string; job: string; mine?: boolean; uploadedAt?: string | null };
	let {
		s,
		closed,
		action,
		menu = [],
		onopen
	}: {
		s: {
			id: string;
			title: string;
			date: string;
			start: string;
			endTime: string | null;
			place: string;
			kind: ShootKind;
			needs: number;
			claims: Claim[];
		};
		closed: boolean;
		/** The card's one button ("Take a spot"), drawn above the card's own press. */
		action?: Snippet;
		/** Extra menu items, each an action the page already offers. */
		menu?: (CtxItem | false | null | undefined)[];
		onopen: () => void;
	} = $props();

	const me = $derived(s.claims.find((c) => c.mine));
	const tone = $derived(s.kind === 'both' ? 'none' : s.kind === 'video' ? 'video' : 'photo');
	// Up to six faces, then "+3": a big shoot never pushes the row wider.
	const SHOW = 6;
	const open = $derived(Math.max(0, s.needs - s.claims.length));
	const faces = $derived(s.claims.slice(0, SHOW));
	const rings = $derived(Math.max(0, Math.min(open, SHOW - faces.length)));
	const more = $derived(s.claims.length + open - faces.length - rings);
	const first = (who: string) => who.split(' ')[0];
</script>

<article
	class="shoot"
	class:mine={!!me}
	use:contextMenu={() => ({
		label: s.title,
		groups: [[{ label: 'Open details', icon: 'info', onselect: onopen }, ...menu]]
	})}
>
	<DateTile date={s.date} tone={tone as 'none'} />
	<div class="body">
		<h3 class="name">
			<button type="button" class="open tap-hit" onclick={onopen}>{s.title}</button>
		</h3>
		<p class="facts">
			<span><Icon name="clock" size={14} />{timeWords(s)}</span>
			{#if s.place}<span><Icon name="pin" size={14} />{s.place}</span>{/if}
		</p>
		<div class="foot">
			<Badge tone={s.kind === 'video' ? 'video' : 'photo'}>
				<Icon name={s.kind === 'video' ? 'video' : 'camera'} size={14} />{KIND_WORDS[s.kind]}
			</Badge>
			<span class="spots" aria-hidden="true">
				{#each faces as c (c.who + c.job)}
					<span class="face" class:you={c.mine} title="{first(c.who)}, {c.job}">
						<Avatar name={c.who} size={24} />
					</span>
				{/each}
				{#each { length: rings } as _, i (i)}<span class="ring"></span>{/each}
				{#if more > 0}<span class="more">+{more}</span>{/if}
			</span>
			<span class="state">
				{#if me?.uploadedAt}
					<StatusChip state="state-done" label="You uploaded" />
				{:else if me && closed}
					<StatusChip state="state-not-yet" label="Pictures not up yet" />
				{:else if me}
					<StatusChip state="state-confirmed" label="You have a spot" />
				{:else if closed}
					<StatusChip label="Closed" />
				{:else}
					<StatusChip label={spotsWords(s)} />
				{/if}
			</span>
			<span class="visually-hidden">
				{s.claims.length
					? `With ${s.claims.map((c) => (c.mine ? 'you' : first(c.who))).join(', ')}.`
					: 'Nobody yet.'}
			</span>
		</div>
	</div>
	{#if action}<div class="act">{@render action()}</div>{/if}
</article>

<style>
	.shoot {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-1) var(--s-3);
		align-items: start;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--ring);
		transition: box-shadow var(--dur-2) var(--ease-out);
	}
	.shoot:hover {
		box-shadow: var(--elev-lifted);
	}
	.shoot.mine {
		box-shadow:
			inset var(--ring-w-3) 0 0 var(--ok),
			var(--ring); /* raw-ok: two shadows, both tokens */
	}
	.body {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.name {
		margin: 0;
		font-size: var(--t-md);
		line-height: var(--lh-snug);
	}
	/* The title's button covers the card, so a press anywhere opens the details. */
	.open {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: var(--w-semi);
		text-align: start;
		cursor: pointer;
	}
	.open::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: var(--r-lg);
	}
	.open:focus-visible {
		outline: none;
	}
	.open:focus-visible::after {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-3);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.facts span {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-1);
	}
	.spots {
		display: inline-flex;
		align-items: center;
	}
	.face,
	.ring {
		display: inline-grid;
		margin-inline-start: calc(var(--s-1) * -1);
		border-radius: var(--r-pill);
		box-shadow: 0 0 0 var(--ring-w-2) var(--card);
	}
	.face:first-child,
	.ring:first-child {
		margin-inline-start: 0;
	}
	.face.you {
		box-shadow: 0 0 0 var(--ring-w-2) var(--ok);
	}
	.ring {
		width: var(--s-6);
		height: var(--s-6);
		border: var(--ring-w-1) dashed var(--ink3);
		background: var(--card);
	}
	.more {
		margin-inline-start: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.act {
		position: relative;
		grid-column: 1 / -1;
		display: flex;
		justify-content: flex-end;
	}
	@media (min-width: 640px) {
		.shoot {
			grid-template-columns: auto minmax(0, 1fr) auto;
			align-items: center;
		}
		.act {
			grid-column: auto;
		}
	}
</style>
