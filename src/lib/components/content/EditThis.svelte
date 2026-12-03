<script lang="ts">
	// "Edit": a small, quiet link to the editor of the thing on screen. The caller shows it only
	// to someone who may edit it (`can(page.data.myRoles, cap)`, or editLinkFor in
	// #lib/content-registry.js); it is never a lead element and never a second menu.
	// The link carries where the person is (`?from=`), so the editor's back link can return
	// there (#lib/back-link.js).
	import { page } from '$app/state';
	import { withFrom } from '#lib/back-link.js';
	import Icon from '../Icon.svelte';

	let { href, label = 'Edit' }: { href: string; label?: string } = $props();
	const to = $derived(withFrom(href, page.url.pathname + page.url.search));
</script>

<a class="edit-this" href={to}>
	<Icon name="edit" size={16} stroke={2.2} /><span>{label}</span>
</a>

<style>
	.edit-this {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--s-6);
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
		white-space: nowrap;
		transition:
			color var(--dur-1) var(--press),
			background-color var(--dur-1) var(--press);
	}
	.edit-this:hover {
		color: var(--ink);
		background: var(--well);
	}
	/* Touch: the 44px floor. */
	@media (pointer: coarse) {
		.edit-this {
			min-height: var(--tap);
			padding: 0 var(--s-3);
		}
	}
</style>
