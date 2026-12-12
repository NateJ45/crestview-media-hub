<script lang="ts">
	// The person's menu, at the right of the top rail (placement "rail": avatar, first name,
	// chevron, the popover opens below it) or as a full row (placement "sidebar": avatar, name,
	// role, popover above it). It holds Appearance, Text size, Interface sounds, My details, Public site, Sign out.
	// A popover with a mouse; a bottom Sheet on touch (`pointer: coarse`), where a small panel is fiddly.
	// Not role="menu": it holds radio groups, so it is a labelled panel and Tab moves through it.
	// Esc closes and returns focus to the row (the popover does that; the Sheet is a dialog).
	import { page } from '$app/state';
	import { preferFor } from '#lib/frame-space.svelte.js';
	import Icon from './Icon.svelte';
	import ThemeChoice from './ThemeChoice.svelte';
	import TextSizeChoice from './TextSizeChoice.svelte';
	import SoundChoice from './SoundChoice.svelte';
	import ActingSwitch from './ActingSwitch.svelte';
	import Sheet from './ui/Sheet.svelte';
	import AvatarRing from './game/AvatarRing.svelte';
	import Avatar from './ui/Avatar.svelte';
	import { faceFor } from './ui/face-for.js';
	import { openFeedback } from './feedback/feedback-state.svelte.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import { xpRailStore } from '#lib/xp-rail.svelte.js';
	import { can, roleLabel, type AnyRole } from '#lib/capabilities.js';
	import { adminGroupsFor } from '#lib/admin-nav.js';
	import { railWorkspace, switchOptions } from '#lib/top-rail.js';

	let {
		who,
		placement = 'sidebar'
	}: { who: { rota: string; role: string }; placement?: 'sidebar' | 'rail' } = $props();
	const railed = $derived(placement === 'rail');

	const uid = $props.id();
	const roles = $derived(page.data.myRoles);
	const canTeam = $derived(can(roles, 'team.enter'));
	// The game layer's level and ring: team pages only (the team layout sets `xpLazy`; the admin
	// layout does not), fetched after the page is drawn (src/lib/xp-rail.svelte.ts).
	const xp = $derived(page.data.xpLazy ? (xpRailStore.rail ?? undefined) : undefined);
	const role = $derived(roleLabel(roles ?? [who.role as AnyRole]));
	// "Switch to ..." rows (the rail's menu only: the sidebar has its own switcher).
	const switches = $derived(
		placement === 'rail'
			? switchOptions(
					roles,
					railWorkspace(roles, page.url.pathname, preferFor(page.data)),
					can(roles, 'admin.enter') ? (adminGroupsFor(roles)[0]?.href ?? null) : null
				)
			: []
	);

	let btn = $state<HTMLButtonElement>();
	let panel = $state<HTMLElement>();
	let open = $state(false);
	let sheetOpen = $state(false);
	let pos = $state({ top: 0, bottom: 0, left: 0, right: 0, width: 0 });

	function coarse() {
		return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
	}

	function toggle() {
		if (coarse()) {
			sheetOpen = true;
			return;
		}
		if (!panel || !btn) return;
		if (open) return panel.hidePopover();
		const r = btn.getBoundingClientRect();
		// In the rail the panel hangs from the button's right edge; in the sidebar it sits above the row.
		pos = railed
			? {
					top: r.bottom + 8,
					bottom: 0,
					left: 0,
					right: Math.max(8, window.innerWidth - r.right),
					width: 288
				}
			: {
					top: 0,
					bottom: window.innerHeight - r.top + 8,
					left: r.left,
					right: 0,
					width: Math.max(r.width, 264)
				};
		panel.showPopover();
	}

	// Into the panel on open: the chosen Appearance option, else the first real control. (The
	// form's first input is type="hidden", which cannot take focus.)
	function focusInside() {
		const first =
			panel?.querySelector<HTMLElement>('input[type="radio"]:checked') ??
			panel?.querySelector<HTMLElement>(
				'input:not([type="hidden"]), a[href], button:not([disabled])'
			);
		first?.focus();
	}
</script>

<svelte:window onresize={() => open && panel?.hidePopover()} />

{#snippet body()}
	{#if xp}
		<a class="gameline" href="/my/learn/progress">
			<AvatarRing
				name={who.rota}
				level={xp.level}
				accent={xp.accent as never}
				frame={xp.frame as never}
				size={40}
			/>
			<span class="gl">
				<strong>Level {xp.level}, {xp.title}</strong><small>{xp.xp} XP. See your progress</small>
			</span>
		</a>
	{/if}
	{#if page.data.linkedChildren?.length}
		<ActingSwitch
			children={page.data.linkedChildren}
			acting={page.data.acting ?? null}
			waiting={page.data.linkedWaiting ?? []}
			guardianOnly={page.data.guardianOnly}
		/>
	{/if}
	<div class="prefs">
		<ThemeChoice compact />
		<TextSizeChoice compact />
		<SoundChoice compact />
	</div>
	<ul class="links">
		{#each switches as s (s.href)}
			<li><a href={s.href} class="row"><Icon name={s.icon} size={20} />{s.label}</a></li>
		{/each}
		{#if canTeam}
			<li><a href="/my/details" class="row"><Icon name="user" size={20} />My details</a></li>
		{/if}
		{#if page.data.tours}
			<li>
				<button
					type="button"
					class="row"
					onclick={() => {
						panel?.hidePopover();
						sheetOpen = false;
						tourStore.helpOpen = true;
					}}
				>
					<Icon name="help" size={20} />Tours and help
				</button>
			</li>
		{/if}
		{#if can(roles, 'feedback.send')}
			<li>
				<button
					type="button"
					class="row"
					onclick={() => {
						panel?.hidePopover();
						sheetOpen = false;
						openFeedback();
					}}
				>
					<Icon name="mail" size={20} />Feedback
				</button>
			</li>
		{/if}
		<li><a href="/" class="row"><Icon name="home" size={20} />Public site</a></li>
		<li>
			<!-- A plain post (a full reload) on purpose: DESIGN.md "Feedback". -->
			<form method="POST" action="/sign-out">
				<button class="row" type="submit"><Icon name="arrow-right" size={20} />Sign out</button>
			</form>
		</li>
	</ul>
{/snippet}

<button
	bind:this={btn}
	type="button"
	class="who"
	class:inrail={railed}
	aria-haspopup="dialog"
	aria-expanded={open || sheetOpen}
	aria-controls="acct-{uid}"
	onclick={toggle}
>
	{#if xp}
		<span class="ringed" data-tour={railed ? 'level-ring' : undefined}>
			<AvatarRing
				name={who.rota}
				level={xp.level}
				accent={xp.accent as never}
				frame={xp.frame as never}
				size={railed ? 32 : 40}
			/>
		</span>
	{:else}
		<!-- No level ring here (the coordinator layout carries none): their chosen face if they have one. -->
		{#if faceFor(who.rota)}
			<Avatar name={who.rota} size={railed ? 32 : 40} />
		{:else}
			<span class="avatar" aria-hidden="true">{who.rota.slice(0, 1)}</span>
		{/if}
	{/if}
	<span class="text">
		<span class="name">{railed ? who.rota.split(' ')[0] : who.rota}</span>
		{#if !railed}<span class="role">{xp ? `Level ${xp.level}, ${xp.title}` : role}</span>{/if}
	</span>
	<span class="chev" aria-hidden="true"><Icon name="chevron" size={18} stroke={2.4} /></span>
	<span class="visually-hidden">: your settings and sign out</span>
</button>

<div
	bind:this={panel}
	id="acct-{uid}"
	class="panel"
	role="dialog"
	aria-label="You: {who.rota}"
	popover="auto"
	style:top={railed ? `${pos.top}px` : undefined}
	style:bottom={railed ? undefined : `${pos.bottom}px`}
	style:left={railed ? 'auto' : `${pos.left}px`}
	style:right={railed ? `${pos.right}px` : undefined}
	style:width="{pos.width}px"
	style:transform-origin={railed ? 'top right' : 'bottom left'}
	ontoggle={(e) => {
		open = (e as ToggleEvent).newState === 'open';
		if (open) focusInside();
		else if (!document.activeElement || document.activeElement === document.body) btn?.focus();
	}}
	onfocusout={(e) => {
		// Tabbing out of the panel closes it, so it is never left drawn over the sidebar.
		const to = e.relatedTarget as Node | null;
		if (open && to && !panel?.contains(to) && to !== btn) panel?.hidePopover();
	}}
>
	{@render body()}
</div>

<Sheet bind:open={sheetOpen} title="You: {who.rota}">
	{@render body()}
</Sheet>

<style>
	.who {
		flex-shrink: 0;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: 52px;
		padding: var(--s-1h) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: color-mix(in srgb, var(--white) 7%, transparent);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--side-line);
		color: var(--white);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: background-color var(--dur-1) var(--press);
	}
	.ringed {
		display: inline-flex;
		flex: none;
		border-radius: var(--r-pill);
	}
	.who:hover,
	.who[aria-expanded='true'] {
		background: var(--side-hover);
	}
	.who:focus-visible {
		outline: 3px solid var(--white);
		outline-offset: 3px;
	}
	.avatar {
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--white) 14%, transparent);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--side-mark);
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: var(--w-bold);
	}
	.gameline {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink);
		text-decoration: none;
		min-height: 44px;
	}
	.gameline:hover {
		background: var(--accbg);
	}
	.gl {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.gl small {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.text {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: var(--lh-head);
	}
	.name {
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.role {
		font-size: var(--t-sm);
		color: var(--side-ink);
	}
	.chev {
		display: inline-flex;
		color: var(--side-ink);
		transform: rotate(-90deg);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.who[aria-expanded='true'] .chev {
		transform: rotate(90deg);
	}
	/* In the rail: the person's first name on the panel surface (the rail is not navy from 1024px). */
	.who.inrail {
		width: auto;
		min-height: var(--btn-h);
		padding: var(--s-1) var(--s-3) var(--s-1) var(--s-1);
		gap: var(--s-2);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		color: var(--ink);
	}
	.who.inrail:hover,
	.who.inrail[aria-expanded='true'] {
		background: var(--ln);
	}
	.who.inrail:focus-visible {
		outline-color: var(--acc);
	}
	.who.inrail .avatar {
		width: 32px;
		height: 32px;
		background: var(--btn);
		box-shadow: none;
		color: var(--btnink);
	}
	.who.inrail .text {
		flex: none;
	}
	.who.inrail .name {
		font-size: var(--t-sm);
		max-width: 9ch;
	}
	.who.inrail .chev {
		color: var(--ink2);
		transform: rotate(90deg);
	}
	.who.inrail[aria-expanded='true'] .chev {
		transform: rotate(-90deg);
	}
	.panel {
		position: fixed;
		top: auto;
		right: auto;
		margin: 0;
		padding: var(--s-4);
		border: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		max-height: calc(100dvh - 24px);
		overflow: auto;
		/* Springs from the trigger's corner: top right under the rail's avatar, bottom left
		   above the sidebar row (DESIGN.md "Menus and the palette open"). */
		transition:
			opacity var(--dur-1) var(--ease-out),
			transform var(--dur-2) var(--ease-spring),
			display var(--dur-2) allow-discrete,
			overlay var(--dur-2) allow-discrete;
	}
	.panel:not(:popover-open) {
		opacity: 0;
		transform: scale(0.96);
		transition-duration: var(--dur-1);
		transition-timing-function: var(--ease-exit);
	}
	@starting-style {
		.panel:popover-open {
			opacity: 0;
			transform: scale(0.9);
		}
	}
	.prefs {
		display: grid;
		gap: var(--s-3);
		padding-bottom: var(--s-3);
		border-bottom: 1px solid var(--ln);
	}
	.links {
		list-style: none;
		margin: var(--s-2) 0 0;
		padding: 0;
		display: grid;
		gap: var(--s-h);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--btn-h-lg);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	@media (prefers-reduced-motion: reduce) {
		.panel:not(:popover-open),
		.chev,
		.who[aria-expanded='true'] .chev {
			transform: none;
		}
		@starting-style {
			.panel:popover-open {
				transform: none;
			}
		}
	}
</style>
