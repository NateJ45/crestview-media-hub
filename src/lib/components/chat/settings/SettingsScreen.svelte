<script lang="ts">
	// Chat settings (build A1, DESIGN.md "Chat settings"): a full-screen page over the chat. From
	// 1024px a left column lists the sections (You, then Leaders for those who have them) and the
	// chosen section sits beside it as grouped rows; below 1024px it is a stack: the list, then a
	// section with a Back to the list. Esc or the round Close goes back to where chat was.
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SECTIONS, sectionOf } from '#lib/chat-prefs.js';
	import Icon from '../../Icon.svelte';
	import MySettings from './MySettings.svelte';
	import LeaderSettings from './LeaderSettings.svelte';
	import HubTools from './HubTools.svelte';
	import type { ComponentProps } from 'svelte';

	type Leader = ComponentProps<typeof LeaderSettings>;
	let {
		data,
		form = null
	}: {
		data: {
			section: string;
			leaders: Record<string, boolean>;
			oversee: boolean;
			roomPrefs: ComponentProps<typeof MySettings>['roomPrefs'];
			managed: Leader['managed'];
			moderation: Leader['moderation'];
			voiceCap: Leader['voiceCap'];
			hubTools?: ComponentProps<typeof HubTools>['tools'] | null;
		};
		form?: (Leader['form'] & { hookUrl?: string }) | null;
	} = $props();

	// The list alone is the phone's first screen; wide, an empty address shows My profile.
	const atList = $derived(!data.section);
	const asked = $derived(sectionOf(data.section || 'profile') ?? SECTIONS[0]);
	// A part that is switched off is not offered: no Voice while voice rooms are off, and no
	// mention of direct messages while they are.
	const dmsOn = $derived(!!(page.data.chatRooms as { dms?: unknown } | undefined)?.dms);
	const you = $derived(
		SECTIONS.filter((s) => s.group === 'you' && (s.key !== 'voice' || !!page.data.voice)).map(
			(s) =>
				s.key === 'privacy' && !dmsOn ? { ...s, label: 'Privacy', lede: 'Who sees you online.' } : s
		)
	);
	const shown = $derived(you.find((s) => s.key === asked.key) ?? asked);
	const leaders = $derived(SECTIONS.filter((s) => s.group === 'leaders' && data.leaders[s.key]));

	let back = $state('/my/chat');
	afterNavigate(({ from }) => {
		const p = from?.url.pathname;
		if (p && p.startsWith('/my/chat') && !p.startsWith('/my/chat/settings'))
			back = p + (from?.url.search ?? '');
	});

	function key(e: KeyboardEvent) {
		if (e.key !== 'Escape' || e.defaultPrevented) return;
		if (document.querySelector('dialog[open], :popover-open')) return;
		e.preventDefault();
		void goto(back);
	}
</script>

<svelte:head>
	<title>{atList ? 'Chat settings' : `${shown.label} · Chat settings`}</title>
</svelte:head>
<svelte:window onkeydown={key} />

{#snippet nav(list: typeof SECTIONS, label: string)}
	<h2 class="group">{label}</h2>
	<ul class="items">
		{#each list as s (s.key)}
			<li>
				<a
					class="item"
					href="/my/chat/settings/{s.key}"
					aria-current={!atList && shown.key === s.key ? 'page' : undefined}
					class:wide-on={atList && s.key === 'profile'}
				>
					<span class="glyph" aria-hidden="true">
						<Icon name={s.icon as 'user'} size={18} />
					</span>
					<span class="name">{s.label}</span>
					<span class="chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

<div class="screen" class:at-list={atList}>
	<nav class="side" aria-label="Chat settings">
		<div class="side-in">
			<div class="side-head">
				<!-- The page's one h1 is the section shown (beside the frame's main), else this list's. -->
				<svelte:element this={atList ? 'h1' : 'p'} class="title">Chat settings</svelte:element>
				<a class="close phone-only" href={back} aria-label="Close chat settings">
					<Icon name="close" size={18} stroke={2.4} />
				</a>
			</div>
			{@render nav(you, 'You')}
			{#if leaders.length}{@render nav(leaders, 'Leaders')}{/if}
			<p class="foot">
				Light or dark, text size and the rest of the hub are in <a href="/my/settings">Settings</a>.
			</p>
		</div>
	</nav>
	<main class="pane" aria-labelledby="set-h">
		<div class="pane-in">
			<header class="pane-head">
				<a class="back phone-only" href="/my/chat/settings">
					<Icon name="arrow-left" size={18} />
					<span>Chat settings</span>
				</a>
				<div class="pane-titles">
					<svelte:element this={atList ? 'h2' : 'h1'} id="set-h" class="pane-title">
						{shown.label}
					</svelte:element>
					<p class="lede">{shown.lede}</p>
				</div>
				<a class="close wide-only" href={back} aria-label="Close chat settings, Esc">
					<Icon name="close" size={18} stroke={2.4} />
					<kbd aria-hidden="true">Esc</kbd>
				</a>
			</header>
			<div class="body">
				{#key shown.key}
					{#if shown.group === 'you'}
						<MySettings section={shown.key} roomPrefs={data.roomPrefs} />
					{:else if shown.key === 'hub' && data.hubTools}
						<HubTools tools={data.hubTools} {form} />
					{:else}
						<LeaderSettings
							section={shown.key}
							managed={data.managed}
							moderation={data.moderation}
							voiceCap={data.voiceCap}
							oversee={data.oversee}
							{form}
						/>
					{/if}
				{/key}
			</div>
		</div>
	</main>
</div>

<style>
	/* Over the whole hub frame, like a room of its own: the list on a quieter surface, the
	   section on the page colour. */
	.screen {
		position: fixed;
		inset: 0;
		z-index: var(--z-top);
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		background: var(--card);
		color: var(--ink);
	}
	.side {
		overflow-y: auto;
		overscroll-behavior: contain;
		background: var(--sf);
	}
	.side-in {
		display: grid;
		gap: var(--s-1);
		padding: var(--s-4) var(--s-3) var(--s-8);
	}
	.side-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		margin-bottom: var(--s-2);
	}
	.title {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	.group {
		margin: var(--s-3) 0 var(--s-1);
		padding: 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.items {
		display: grid;
		gap: var(--s-h);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.item {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--input-h);
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink);
		font-size: var(--t-base);
		font-weight: var(--w-medium);
		text-decoration: none;
		transition: background var(--dur-1) var(--ease-out);
	}
	.item:hover {
		background: var(--sf2);
	}
	.item[aria-current='page'] {
		background: var(--accbg);
		color: var(--acc);
	}
	.glyph {
		display: grid;
		place-items: center;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-sm);
		background: var(--card);
		box-shadow: var(--ring);
		color: var(--ink2);
	}
	.item[aria-current='page'] .glyph {
		color: var(--acc);
	}
	.name {
		flex: 1;
		min-width: 0;
	}
	.chev {
		display: flex;
		color: var(--ink2);
	}
	.foot {
		margin: var(--s-4) var(--s-2) 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.foot a {
		color: var(--acc);
	}
	.pane {
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.pane-in {
		display: grid;
		gap: var(--s-4);
		max-width: var(--measure-wide);
		padding: var(--s-4) var(--s-3) var(--s-12);
	}
	.pane-head {
		display: grid;
		gap: var(--s-2);
	}
	.pane-titles {
		display: grid;
		gap: var(--s-1);
	}
	.pane-title {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	.lede {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-base);
	}
	.body {
		display: grid;
		gap: var(--s-4);
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		justify-self: start;
		min-height: var(--tap);
		color: var(--acc);
		font-size: var(--t-base);
		font-weight: var(--w-medium);
		text-decoration: none;
	}
	.close {
		flex: none;
		display: grid;
		justify-items: center;
		gap: var(--s-h);
		color: var(--ink2);
		text-decoration: none;
	}
	.close > :global(svg) {
		box-sizing: content-box;
		padding: var(--s-2h);
		border-radius: var(--r-pill);
		box-shadow: var(--ring-firm);
		transition: background var(--dur-1) var(--ease-out);
	}
	.close:hover > :global(svg) {
		background: var(--sf2);
		color: var(--ink);
	}
	kbd {
		font: inherit;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.item:focus-visible,
	.close:focus-visible,
	.back:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the control */
	}
	/* Phones: a stack. The list first; a picked section takes the whole screen. */
	@media (max-width: 1023.98px) {
		.wide-only {
			display: none;
		}
		.screen.at-list .pane,
		.screen:not(.at-list) .side {
			display: none;
		}
		.item {
			min-height: var(--row-list);
		}
	}
	@media (min-width: 1024px) {
		.phone-only,
		.chev {
			display: none;
		}
		.screen {
			grid-template-columns: minmax(calc(var(--s-16) * 3.5), 1fr) minmax(0, 2.4fr);
		}
		.side-in {
			justify-self: end;
			width: min(100%, calc(var(--s-16) * 4.5));
			padding: var(--s-12) var(--s-4) var(--s-8);
		}
		.pane-in {
			padding: var(--s-12) var(--s-8) var(--s-16);
		}
		.pane-head {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: start;
		}
		.item.wide-on {
			background: var(--accbg);
			color: var(--acc);
		}
	}
	@media (pointer: coarse) {
		.item {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.item,
		.close > :global(svg) {
			transition: none;
		}
	}
</style>
