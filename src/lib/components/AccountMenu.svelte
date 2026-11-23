<script lang="ts">
	// The sidebar foot: one compact row (avatar, name, role, chevron) that opens the person's
	// menu: Appearance, Text size, My details, Public site, Sign out. A popover above the row
	// with a mouse; a bottom Sheet on touch (`pointer: coarse`), where a small panel is fiddly.
	// Not role="menu": it holds radio groups, so it is a labelled panel and Tab moves through it.
	// Esc closes and returns focus to the row (the popover does that; the Sheet is a dialog).
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import ThemeChoice from './ThemeChoice.svelte';
	import TextSizeChoice from './TextSizeChoice.svelte';
	import Sheet from './ui/Sheet.svelte';
	import { can, roleLabel, type AnyRole } from '#lib/capabilities.js';

	let { who }: { who: { rota: string; role: string } } = $props();

	const uid = $props.id();
	const roles = $derived(page.data.myRoles);
	const canTeam = $derived(can(roles, 'team.enter'));
	const role = $derived(roleLabel(roles ?? [who.role as AnyRole]));

	let btn = $state<HTMLButtonElement>();
	let panel = $state<HTMLElement>();
	let open = $state(false);
	let sheetOpen = $state(false);
	let pos = $state({ bottom: 0, left: 0, width: 0 });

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
		pos = { bottom: window.innerHeight - r.top + 8, left: r.left, width: Math.max(r.width, 264) };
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
	<div class="prefs">
		<ThemeChoice compact />
		<TextSizeChoice compact />
	</div>
	<ul class="links">
		{#if canTeam}
			<li><a href="/my/details" class="row"><Icon name="user" size={20} />My details</a></li>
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
	aria-haspopup="dialog"
	aria-expanded={open || sheetOpen}
	aria-controls="acct-{uid}"
	onclick={toggle}
>
	<span class="avatar" aria-hidden="true">{who.rota.slice(0, 1)}</span>
	<span class="text">
		<span class="name">{who.rota}</span>
		<span class="role">{role}</span>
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
	style:bottom="{pos.bottom}px"
	style:left="{pos.left}px"
	style:width="{pos.width}px"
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
		padding: 6px var(--s-3);
		border: 0;
		border-radius: var(--r-md);
		background: rgba(255, 255, 255, 0.07);
		box-shadow: inset 0 0 0 1px var(--side-line);
		color: #ffffff;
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
		outline: 3px solid #ffffff;
		outline-offset: 3px;
	}
	.avatar {
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		border-radius: var(--r-pill);
		background: rgba(255, 255, 255, 0.14);
		box-shadow: inset 0 0 0 2px var(--side-mark);
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 700;
	}
	.text {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.25;
	}
	.name {
		font-size: var(--t-base);
		font-weight: 700;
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
		transition:
			opacity var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-out),
			display var(--dur-1) allow-discrete,
			overlay var(--dur-1) allow-discrete;
	}
	.panel:not(:popover-open) {
		opacity: 0;
		transform: translateY(4px);
	}
	@starting-style {
		.panel:popover-open {
			opacity: 0;
			transform: translateY(4px);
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
		gap: 2px;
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
		font-weight: 600;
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
	}
</style>
