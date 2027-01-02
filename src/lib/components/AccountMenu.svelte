<script lang="ts">
	// The person's menu, at the right of the top bar: their face alone, the name kept for screen
	// readers, the panel below it. It holds Appearance, Text size, Interface sounds, My details,
	// "Tools and settings" (everything that is not one of the places), Public site, Sign out; and
	// below 1024px, where there is no right rail, To-dos and Tours and help.
	// A popover with a mouse; a bottom Sheet on touch (`pointer: coarse`), where a small panel is fiddly.
	// Not role="menu": it holds radio groups, so it is a labelled panel and Tab moves through it.
	// Esc closes and returns focus to the row (the popover does that; the Sheet is a dialog).
	import { beforeNavigate } from '$app/navigation';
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
	import { can } from '#lib/capabilities.js';
	import type { AdminFlags } from '#lib/admin-nav.js';
	import { footLinks, hasTools, leaderMenu, TOOLS } from '#lib/main-nav.js';
	import { framePanels } from '#lib/frame-panels.svelte.js';
	import { device } from '#lib/install.svelte.js';
	import StudioCredit from './StudioCredit.svelte';

	let { who }: { who: { rota: string } } = $props();

	const uid = $props.id();
	const roles = $derived(page.data.myRoles);
	const canTeam = $derived(can(roles, 'team.enter'));
	// The person's own utilities, (help, settings), here and on Tools and settings (main-nav.ts).
	const foot = $derived(footLinks(roles).filter((i) => i.href !== '/my/details'));
	// The leaders' four lines, only those that open for this person (main-nav.ts `leaderMenu`).
	const flags = $derived((page.data as { adminFlags?: AdminFlags }).adminFlags);
	const lead = $derived(leaderMenu(roles, flags));
	const LEAD_ICON = {
		needs: 'needs',
		overview: 'staff',
		signups: 'enquiries',
		reports: 'report',
		settings: 'hub-settings'
	} as const;
	const canInstall = $derived(device.ready && device.install === 'prompt');

	let btn = $state<HTMLButtonElement>();
	let panel = $state<HTMLElement>();
	let open = $state(false);
	let sheetOpen = $state(false);
	let pos = $state({ top: 0, right: 0 });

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
		// The panel hangs from the button's right edge.
		pos = { top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) };
		panel.showPopover();
	}

	function shut() {
		panel?.hidePopover();
		sheetOpen = false;
	}
	// Choosing a page closes the menu at the press, so it never lies over the page that opens (both
	// first-time testers thought nothing had happened, 2027-01-01).
	beforeNavigate(shut);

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
		{#if can(roles, 'todos.read')}
			<li class="narrow">
				<button
					type="button"
					class="row"
					onclick={() => {
						shut();
						framePanels.open = 'todos';
					}}
				>
					<Icon name={sem('todos').icon} size={20} />To-dos
				</button>
			</li>
		{/if}
		{#if hasTools(roles)}
			<li>
				<a href={TOOLS.href} class="row" data-tour="nav-tools">
					<Icon name={sem('tools').icon} size={20} />{TOOLS.label}
				</a>
			</li>
		{/if}
		{#each foot as f (f.href)}
			<li><a href={f.href} class="row"><Icon name={f.icon} size={20} />{f.label}</a></li>
		{/each}
		{#each lead as l (l.id)}
			<li>
				<a
					href={l.href}
					class="row"
					data-tour={l.id === 'settings' ? 'nav-hub-settings' : undefined}
				>
					<Icon name={sem(LEAD_ICON[l.id]).icon} size={20} />{l.label}
				</a>
			</li>
		{/each}
		{#if canInstall}
			<li>
				<button
					type="button"
					class="row"
					onclick={() => {
						shut();
						void device.promptInstall();
					}}
				>
					<Icon name="smartphone" size={20} />Install the app
				</button>
			</li>
		{/if}
		{#if page.data.tours}
			<li class="narrow">
				<button
					type="button"
					class="row"
					onclick={() => {
						shut();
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
						shut();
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
	aria-haspopup="dialog"
	aria-expanded={open || sheetOpen}
	aria-controls="acct-{uid}"
	onclick={toggle}
>
	<!-- Their chosen face if they have one. Levels and rings live in the Academy only. -->
	{#if faceFor(who.rota)}
		<Avatar name={who.rota} size={32} />
	{:else}
		<span class="avatar" aria-hidden="true">{who.rota.slice(0, 1)}</span>
	{/if}
	<span class="visually-hidden">{who.rota.split(' ')[0]}: your settings and sign out</span>
</button>

<div
	bind:this={panel}
	id="acct-{uid}"
	class="panel"
	role="dialog"
	aria-label="You: {who.rota}"
	popover="auto"
	style:top="{pos.top}px"
	style:right="{pos.right}px"
	ontoggle={(e) => {
		open = (e as ToggleEvent).newState === 'open';
		if (open) focusInside();
		else if (!document.activeElement || document.activeElement === document.body) btn?.focus();
	}}
	onfocusout={(e) => {
		// Tabbing out of the panel closes it, so it is never left drawn over the page.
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
	/* The face alone, a round 44px target on whatever the bar is. */
	.who {
		flex-shrink: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		width: var(--tap);
		height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--ink);
		font: inherit;
		cursor: pointer;
		transition: background-color var(--dur-1) var(--press);
	}
	.who:hover,
	.who[aria-expanded='true'] {
		background: var(--sf2);
	}
	.who:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.avatar {
		width: 32px;
		height: 32px;
		flex-shrink: 0;
		border-radius: var(--r-pill);
		background: var(--btn);
		color: var(--btnink);
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: var(--w-bold);
	}
	/* From 1024px these are on the right rail. */
	@media (min-width: 1024px) {
		.narrow {
			display: none;
		}
	}
	.panel {
		position: fixed;
		inset: auto;
		width: 18rem;
		margin: 0;
		padding: var(--s-4);
		border: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		max-height: calc(100dvh - 24px);
		overflow: auto;
		/* Springs from the corner under the face (DESIGN.md "Menus and the palette open"). */
		transform-origin: top right;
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
		.panel:not(:popover-open) {
			transform: none;
		}
		@starting-style {
			.panel:popover-open {
				transform: none;
			}
		}
	}
</style>
