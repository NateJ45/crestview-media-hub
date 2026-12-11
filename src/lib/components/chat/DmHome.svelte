<script lang="ts">
	// Messages, the direct messages home (/my/chat/dm): a "Messages" title with Find and New message, a row of the
	// people you talk to most recently (large faces with their presence), then every conversation,
	// newest first: face (two stacked for a group), name, the newest line ("You: ..." for yours) and
	// how long ago ("11d", "3mo", with the words read out). Private between the people in it; leaders
	// see a message only if someone reports it. On a phone it is its own screen: a back arrow to
	// the channel list beside the title, and your own panel at the foot.
	import { page } from '$app/state';
	import { agoShort, roomHref, type DmItem } from '#lib/chat-ui.js';
	import { presence } from '#lib/chat-presence.svelte.js';
	import { PRESENCE_WORDS } from '#lib/chat.js';
	import ChatAvatar from '#lib/components/chat/ChatAvatar.svelte';
	import DmStart from '#lib/components/chat/DmStart.svelte';
	import UserPanel from '#lib/components/chat/UserPanel.svelte';
	import Field from '#lib/components/ui/Field.svelte';
	import IconButton from '#lib/components/ui/IconButton.svelte';
	import IconTile from '#lib/components/ui/IconTile.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { expand } from '#lib/motion.js';
	import RoomActions from './RoomActions.svelte';
	import { withMarks } from '#lib/chat-marks.svelte.js';
	import { contextMenu } from '../ui/context-menu.svelte.js';

	const dms = $derived(
		withMarks(
			((page.data.chatRooms as { dms?: DmItem[] | null } | undefined)?.dms ?? []) as DmItem[]
		)
	);
	const now = new Date().toISOString();
	let startOpen = $state(false);
	// A right-click or a long press on a conversation: the same menu as its row in the rail.
	let acts = $state<RoomActions>();
	const menuOf = (id: string) => {
		const d = dms.find((x) => x.id === id);
		return d ? (acts?.menu(d, d.label, true) ?? null) : null;
	};
	let finding = $state(false);
	let find = $state('');
	const shown = $derived.by(() => {
		const q = find.trim().toLowerCase();
		return q ? dms.filter((d) => d.label.toLowerCase().includes(q)) : dms;
	});
	// The recent people: the other person of each 1:1, newest first, at most eight.
	const recent = $derived(
		dms
			.filter((d) => !d.group && d.people[0])
			.slice(0, 8)
			.map((d) => ({ id: d.id, p: d.people[0] }))
	);
</script>

<section class="dmh" aria-labelledby="dmh-h">
	<header class="head">
		<div class="ttl">
			<span class="back">
				<IconButton icon="arrow-left" label="Back to rooms" href="/my/chat" />
			</span>
			<h1 id="dmh-h">Messages</h1>
		</div>
		<div class="tools">
			<IconButton
				icon="search"
				label="Find a conversation"
				aria-expanded={finding}
				onclick={() => {
					finding = !finding;
					if (!finding) find = '';
				}}
			/>
			<span class="new">
				<IconButton icon="plus" label="New message" onclick={() => (startOpen = true)} />
			</span>
		</div>
		<p class="sub">Private between you. Leaders see a message only if it is reported.</p>
		{#if finding}
			<div class="findrow" transition:expand>
				<Field id="dmh-q" type="search" label="Find a conversation" hideLabel bind:value={find} />
			</div>
		{/if}
	</header>

	{#if recent.length > 1 && !find}
		<ul class="recent" aria-label="Recent people">
			{#each recent as r (r.id)}
				{@const st = presence.of(r.p.pid)}
				<li>
					<a class="rt" href={roomHref(r.id)} use:contextMenu={() => menuOf(r.id)}>
						<ChatAvatar name={r.p.first} pid={r.p.pid} size="lg" presence={st} />
						<span class="rn">{r.p.first}</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}

	{#if shown.length}
		<ul class="rows">
			{#each shown as d (d.id)}
				{@const one = !d.group ? d.people[0] : null}
				{@const st = one ? presence.of(one.pid) : null}
				{@const ago = d.lastAt ? agoShort(d.lastAt, now) : null}
				<li>
					<a
						class="row"
						class:unread={d.unread > 0}
						href={roomHref(d.id)}
						use:contextMenu={() => menuOf(d.id)}
					>
						{#if one}
							<ChatAvatar name={one.first} pid={one.pid} presence={st} />
						{:else}
							<span class="stack" aria-hidden="true">
								{#each d.people.slice(0, 2) as p (p.pid)}
									<ChatAvatar name={p.first} pid={p.pid} size="sm" />
								{/each}
							</span>
						{/if}
						<span class="txt">
							<span class="nm">{d.label}</span>
							<span class="meta">
								{#if d.preview}{d.preview}{:else if d.group}{d.people.length + 1} people{:else if st}{PRESENCE_WORDS[
										st
									]}{/if}
							</span>
						</span>
						<span class="end">
							{#if ago}
								<time class="when" datetime={d.lastAt}>
									<span aria-hidden="true">{ago.short}</span><span class="visually-hidden">
										{ago.words}
									</span>
								</time>
							{/if}
							{#if d.unread > 0}<span class="count">
									{d.unread}<span class="visually-hidden"> unread</span>
								</span>{/if}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{:else if find.trim()}
		<p class="nobody">No conversation by that name.</p>
	{:else}
		<div class="none">
			<IconTile sem="chat-room-dm" size="lg" />
			<p class="lead">No conversations yet</p>
			<p>Message one person, or up to nine for a small group. Under-18s are never in them.</p>
			<Button onclick={() => (startOpen = true)}>New message</Button>
		</div>
	{/if}
	<div class="foot"><UserPanel /></div>
</section>

<DmStart bind:open={startOpen} />
<RoomActions bind:this={acts} />

<style>
	.dmh {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}
	.head {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		padding: var(--s-4) var(--s-3) var(--s-3) var(--s-4);
	}
	h1 {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
	}
	.ttl {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		min-width: 0;
	}
	.back {
		display: inline-flex;
		margin-inline-start: calc(var(--s-2) * -1);
	}
	.tools {
		display: flex;
		gap: var(--s-1);
	}
	/* New message: the one filled button on the screen. */
	.new :global(a),
	.new :global(button) {
		background: var(--btn);
		color: var(--btnink);
	}
	.sub {
		grid-column: 1 / -1;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.findrow {
		grid-column: 1 / -1;
		padding-top: var(--s-1);
	}
	/* The recent people: large faces in a row that scrolls sideways on its own. */
	.recent {
		display: flex;
		gap: var(--s-2);
		margin: 0;
		padding: 0 var(--s-4) var(--s-3);
		overflow-x: auto;
		list-style: none;
		scrollbar-width: none;
	}
	.rt {
		display: grid;
		justify-items: center;
		gap: var(--s-1);
		width: calc(var(--s-16) + var(--s-12));
		flex: none;
		padding: var(--s-3) var(--s-1) var(--s-2);
		border-radius: var(--r-lg);
		background: var(--sf2);
		color: var(--ink);
		text-decoration: none;
	}
	.rn {
		max-width: 100%;
		overflow: hidden;
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.rows {
		display: grid;
		gap: var(--s-h);
		margin: 0;
		padding: 0 var(--s-2) var(--s-2);
		list-style: none;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--s-16);
		padding: var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		transition: background var(--dur-1) var(--ease-out);
	}
	.row:hover,
	.row:focus-visible {
		background: var(--sf2);
	}
	/* A group: two faces, the second over the first's lower corner. */
	.stack {
		position: relative;
		flex: none;
		width: var(--s-10);
		height: var(--s-10);
	}
	.stack > :global(*) {
		position: absolute;
	}
	.stack > :global(*:first-child) {
		top: 0;
		inset-inline-start: 0;
	}
	.stack > :global(*:last-child:not(:first-child)) {
		bottom: 0;
		inset-inline-end: 0;
		border-radius: var(--r-pill);
		box-shadow: 0 0 0 var(--ring-w-2) var(--page);
	}
	.txt {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.nm,
	.meta {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.nm {
		font-size: var(--t-md);
		font-weight: var(--w-medium);
	}
	.unread .nm,
	.unread .meta {
		color: var(--ink);
		font-weight: var(--w-bold);
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-base);
	}
	.end {
		display: grid;
		justify-items: end;
		gap: var(--s-1);
		align-self: start;
		padding-top: var(--s-1);
	}
	.when {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.count {
		min-width: var(--s-5);
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--ink);
		color: var(--card);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		text-align: center;
	}
	.nobody {
		margin: var(--s-4);
		color: var(--ink2);
	}
	.none {
		display: grid;
		justify-items: center;
		gap: var(--s-2);
		max-width: 28rem; /* raw-ok: a reading measure for the empty state */
		margin: var(--s-12) auto;
		padding: 0 var(--s-4);
		color: var(--ink2);
		text-align: center;
	}
	.none p {
		margin: 0;
	}
	.lead {
		color: var(--ink);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
	/* Your own panel: at the foot on a phone (wider, the rail has it). */
	.foot {
		position: sticky;
		bottom: 0;
		margin-top: auto;
	}
	@media (min-width: 1024px) {
		.back,
		.foot {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.row {
			transition: none;
		}
	}
</style>
