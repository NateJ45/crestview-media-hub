<script lang="ts">
	// The person's menu, at the right of the top rail (placement "rail": the avatar alone, the
	// name kept for screen readers; the popover opens below it) or as a full row (placement "sidebar": avatar, name,
	// role, popover above it). It holds Appearance, Text size, Interface sounds, My details, Public site, Sign out.
	// A popover with a mouse; a bottom Sheet on touch (`pointer: coarse`), where a small panel is fiddly.
	// Not role="menu": it holds radio groups, so it is a labelled panel and Tab moves through it.
	// Esc closes and returns focus to the row (the popover does that; the Sheet is a dialog).
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import { sem } from '#lib/semantics.js';
	import ThemeChoice from './ThemeChoice.svelte';
	import TextSizeChoice from './TextSizeChoice.svelte';
	import SoundChoice from './SoundChoice.svelte';
	import ActingSwitch from './ActingSwitch.svelte';
	import Sheet from './ui/Sheet.svelte';
	import Avatar from './ui/Avatar.svelte';
	import { faceFor } from './ui/face-for.js';
	import { openFeedback } from './feedback/feedback-state.svelte.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import { can, roleLabel, type AnyRole } from '#lib/capabilities.js';
	import type { AdminFlags } from '#lib/admin-nav.js';
	import { hubSettingsHref, HUB_SETTINGS } from '#lib/lead-nav.js';
	import { footLinks } from '#lib/main-nav.js';
	import { device } from '#lib/install.svelte.js';
	import StudioCredit from './StudioCredit.svelte';

	let {
		who,
		placement = 'sidebar'
	}: { who: { rota: string; role: string }; placement?: 'sidebar' | 'rail' } = $props();
	const railed = $derived(placement === 'rail');

	const uid = $props.id();
	const roles = $derived(page.data.myRoles);
	const canTeam = $derived(can(roles, 'team.enter'));
	const role = $derived(roleLabel(roles ?? [who.role as AnyRole]));
	// The person's own utilities, the same links as the sidebar's foot (help, settings): on a phone
	// this menu is where they live, since the bar holds places only (main-nav.ts).
	const foot = $derived(footLinks(roles).filter((i) => i.href !== '/my/details'));
	// Hub-wide pages (Content, Setup) are an admin's, kept under this menu (calmer hub take, change 10).
	const flags = $derived((page.data as { adminFlags?: AdminFlags }).adminFlags);
	const hubHref = $derived(can(roles, 'admin.enter') ? hubSettingsHref(roles, flags) : null);
	const canInstall = $derived(device.ready && device.install === 'prompt');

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

{#snippet body(credit: boolean)}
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
		{#if canTeam || can(roles, 'team.directory')}
			<li><a href="/my/details" class="row"><Icon name="user" size={20} />My details</a></li>
		{/if}
		{#each foot as f (f.href)}
			<li><a href={f.href} class="row"><Icon name={f.icon} size={20} />{f.label}</a></li>
		{/each}
		{#if hubHref}
			<li>
				<a href={hubHref} class="row" data-tour="nav-hub-settings">
					<Icon name={sem('hub-settings').icon} size={20} />{HUB_SETTINGS}
				</a>
			</li>
		{/if}
		{#if can(roles, 'admin.enter')}
			<li>
				<a href="/admin/all" class="row" data-tour="nav-admin-all">
					<Icon name="list" size={20} />All leader pages
				</a>
			</li>
		{/if}
		{#if canInstall}
			<li>
				<button
					type="button"
					class="row"
					onclick={() => {
						panel?.hidePopover();
						sheetOpen = false;
						void device.promptInstall();
					}}
				>
					<Icon name="smartphone" size={20} />Install the app
				</button>
			</li>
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
	{#if credit}<div class="made"><StudioCredit align="center" /></div>{/if}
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
	<!-- Their chosen face if they have one. Levels and rings live in the Academy only. -->
	{#if faceFor(who.rota)}
		<Avatar name={who.rota} size={railed ? 32 : 40} />
	{:else}
		<span class="avatar" aria-hidden="true">{who.rota.slice(0, 1)}</span>
	{/if}
	{#if railed}
		<span class="visually-hidden">{who.rota.split(' ')[0]}</span>
	{:else}
		<span class="text">
			<span class="name">{who.rota}</span>
			<span class="role">{role}</span>
		</span>
		<span class="chev" aria-hidden="true"><Icon name="chevron" size={18} stroke={2.4} /></span>
	{/if}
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
	{@render body(false)}
</div>

<Sheet bind:open={sheetOpen} title="You: {who.rota}">
	{@render body(true)}
</Sheet>

<style>
	.made {
		padding: var(--s-4) 0 var(--s-2);
	}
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
	/* In the rail: the face alone, a round 44px target on the page surface. */
	.who.inrail {
		justify-content: center;
		width: var(--tap);
		min-width: var(--tap);
		height: var(--tap);
		min-height: var(--tap);
		padding: 0;
		border-radius: var(--r-pill);
		background: transparent;
		box-shadow: none;
		color: var(--ink);
	}
	.who.inrail:hover,
	.who.inrail[aria-expanded='true'] {
		background: var(--sf2);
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
