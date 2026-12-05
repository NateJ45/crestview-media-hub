<script lang="ts">
	// The Chat place's room list: a "Jump to" button, "Mentions and replies", rooms grouped by team,
	// Leaders and Everyone, and a collapsed "Other teams" for rooms a leader may read without being
	// on that team. An unread count is a neutral pill (never red, never the only signal: the name
	// goes bold and the words are read out). From 1024px it is the left column; below that it is the
	// whole room list.
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { ASK_HREF, MENTIONS_HREF, groupRooms, roomHref, type RoomItem } from '#lib/chat-ui.js';
	import type { TeamId } from '#lib/teams.js';
	import { expand } from '#lib/motion.js';
	import { dayDate, withAmPm } from '#lib/team.js';
	import Icon from '../Icon.svelte';

	let {
		rooms,
		mayCreate,
		mayAsk = false,
		onjump
	}: {
		rooms: RoomItem[];
		mayCreate: (TeamId | 'everyone')[];
		/** Not a leader: show "Ask the leaders" (step 5). Leaders get the "Asks" group instead. */
		mayAsk?: boolean;
		onjump: () => void;
	} = $props();

	const grouped = $derived(groupRooms(rooms));
	const manage = $derived(mayCreate.length > 0 || can(page.data.myRoles, 'chat.moderate'));
	const path = $derived(page.url.pathname);
	let otherOpen = $state(false);
	const otherUnread = $derived(grouped.other.reduce((n, r) => n + r.unread, 0));
	const current = (id: string) => page.params.room === id;
	// "9:30 am · Sun, Dec 6", and "Read only" once its pack down is over.
	const crewWhen = (s: NonNullable<RoomItem['sunday']>) =>
		[s.time ? withAmPm(s.time) : null, dayDate(s.date), s.phase === 'over' ? 'Read only' : null]
			.filter(Boolean)
			.join(' · ');
</script>

{#snippet row(r: RoomItem)}
	<a
		class="item"
		class:unread={r.unread > 0}
		href={roomHref(r.id)}
		aria-current={current(r.id) ? 'page' : undefined}
	>
		{#if r.sunday}
			<span class="name crew">
				<span class="svc">{r.sunday.service}</span>
				<span class="when">{crewWhen(r.sunday)}</span>
			</span>
		{:else if r.ask}
			<span class="name">{r.ask.who}</span>
			{#if r.ask.waiting}
				<span class="wait">Waiting<span class="visually-hidden"> for a leader's reply</span></span>
			{/if}
		{:else}
			<span class="name">{r.label}</span>
		{/if}
		{#if r.unread > 0}
			<span class="count">{r.unread}<span class="visually-hidden"> unread</span></span>
		{/if}
	</a>
{/snippet}

<nav class="rail" aria-label="Chat rooms" data-tour="chat-rail">
	<button type="button" class="jump" onclick={onjump}>
		<Icon name="search" size={16} />
		<span class="jw">Jump to</span>
		<kbd class="kbd-only">Ctrl K</kbd>
	</button>

	<a
		class="item mentions"
		href={MENTIONS_HREF}
		aria-current={path === MENTIONS_HREF ? 'page' : undefined}
	>
		<span class="name">Mentions and replies</span>
	</a>

	{#if mayAsk}
		<a
			class="item askrow"
			class:unread={(grouped.ask?.unread ?? 0) > 0}
			href={grouped.ask ? roomHref(grouped.ask.id) : ASK_HREF}
			aria-current={(grouped.ask && current(grouped.ask.id)) || path === ASK_HREF
				? 'page'
				: undefined}
			data-tour="chat-ask"
		>
			<span class="askicon" aria-hidden="true"><Icon name="lock" size={16} /></span>
			<span class="name asknames">
				<span class="svc">Ask the leaders</span>
				<span class="when">Only the leaders can read it</span>
			</span>
			{#if (grouped.ask?.unread ?? 0) > 0}
				<span class="count">{grouped.ask?.unread}<span class="visually-hidden"> unread</span></span>
			{/if}
		</a>
	{/if}

	{#each grouped.groups as g (g.key)}
		<section
			class="group"
			aria-labelledby="rg-{g.key}"
			data-tour={g.key === 'asks' ? 'chat-asks' : undefined}
		>
			<h2 id="rg-{g.key}">{g.label}</h2>
			<ul>
				{#each g.rooms as r (r.id)}
					<li>{@render row(r)}</li>
				{/each}
			</ul>
		</section>
	{/each}

	{#if grouped.other.length}
		<section class="group">
			<h2 class="other">
				<button
					type="button"
					class="disc"
					aria-expanded={otherOpen}
					aria-controls="rg-other"
					onclick={() => (otherOpen = !otherOpen)}
				>
					<span class="chev" class:open={otherOpen}><Icon name="chevron" size={14} /></span>
					Other teams
					{#if !otherOpen && otherUnread > 0}
						<span class="count">{otherUnread}<span class="visually-hidden"> unread</span></span>
					{/if}
				</button>
			</h2>
			{#if otherOpen}
				<div id="rg-other" transition:expand>
					<p class="quiet">Leaders can read these.</p>
					<ul>
						{#each grouped.other as r (r.id)}
							<li>{@render row(r)}</li>
						{/each}
					</ul>
				</div>
			{/if}
		</section>
	{/if}

	{#if manage}
		<a
			class="item manage"
			href="/my/chat/manage"
			aria-current={path.startsWith('/my/chat/manage') ? 'page' : undefined}
		>
			<Icon name="plus" size={16} />
			<span class="name">Rooms and shelf</span>
		</a>
	{/if}
	{#if can(page.data.myRoles, 'chat.oversee')}
		<a class="item manage" href="/admin/chat">
			<Icon name="shield" size={16} />
			<span class="name">Chat oversight</span>
		</a>
	{/if}
</nav>

<style>
	.rail {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		min-height: 0;
		padding: var(--s-3);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.jump {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--input-h);
		margin-bottom: var(--s-1);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		text-align: start;
		cursor: pointer;
		transition: box-shadow var(--dur-1) var(--ease-out);
	}
	.jump:hover {
		box-shadow: var(--ring-firm);
	}
	.jw {
		flex: 1;
	}
	kbd {
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: var(--sf);
		box-shadow: var(--ring-firm);
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-xs);
	}
	.group h2 {
		margin: var(--s-3) 0 var(--s-1);
		padding: 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.group h2.other {
		padding: 0;
	}
	ul {
		display: grid;
		gap: 1px; /* raw-ok: a hairline gap between rows */
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.item {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--side-row);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		font-size: var(--t-sm);
		text-decoration: none;
		transition: background var(--dur-1) var(--ease-out);
	}
	.item:hover {
		background: var(--sf2);
	}
	.item[aria-current='page'] {
		background: var(--accbg);
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.item.unread .name {
		font-weight: var(--w-bold);
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* A crew room reads as service over start time, like a ticket stub. */
	.crew {
		display: flex;
		flex-direction: column;
		padding-block: var(--s-1);
		white-space: normal;
	}
	.svc {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.when {
		overflow: hidden;
		color: var(--ink2);
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
		font-variant-numeric: tabular-nums;
	}
	.item[aria-current='page'] .when {
		color: inherit;
	}
	.count {
		display: grid;
		place-items: center;
		min-width: var(--s-5);
		height: var(--s-5);
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-none);
	}
	.item:focus-visible,
	.jump:focus-visible,
	.disc:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -2px; /* raw-ok: the ring sits inside a tight row */
	}
	.mentions {
		margin-bottom: var(--s-1);
	}
	/* Ask the leaders: a quiet lock badge and a second line saying who reads it. */
	.askrow {
		margin-bottom: var(--s-1);
		box-shadow: var(--ring);
	}
	.askicon {
		display: inline-grid;
		flex: none;
		place-items: center;
		width: var(--s-6);
		height: var(--s-6);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
	}
	.item[aria-current='page'] .askicon {
		background: var(--card);
		color: inherit;
	}
	.asknames {
		display: flex;
		flex-direction: column;
		padding-block: var(--s-1);
		white-space: normal;
	}
	/* A waiting ask: a neutral word, never red (an unanswered ask is not a fault). */
	.wait {
		flex: none;
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		box-shadow: var(--ring-firm);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-body);
	}
	.manage {
		margin-top: auto;
		color: var(--ink2);
	}
	.manage ~ .manage {
		margin-top: 0;
	}
	.disc {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		width: 100%;
		min-height: var(--side-row);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: inherit;
		font: inherit;
		letter-spacing: inherit;
		text-transform: inherit;
		cursor: pointer;
	}
	.disc:hover {
		background: var(--sf2);
	}
	.chev {
		display: inline-grid;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.chev.open {
		transform: rotate(90deg); /* raw-ok: a quarter turn, the disclosure chevron */
	}
	.quiet {
		margin: 0 0 var(--s-1);
		padding: 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	@media (pointer: coarse) {
		.item,
		.disc {
			min-height: var(--tap);
		}
		.jump {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chev,
		.item,
		.jump {
			transition: none;
		}
	}
</style>
