<script lang="ts">
	// The frame of a settings page (DESIGN.md "Admin, edit and settings pages", template 1): a
	// section list on the left that follows the scroll, and one reading-width column of
	// `SettingsGroup`s, every group on the page at once. Below 1024px the list is left out and the
	// groups simply stack: their own headings are the map. The list holds this page's sections
	// only (anchors), never links to other pages.
	import type { Snippet } from 'svelte';

	export type SettingsSection = {
		/** The `id` of the `SettingsGroup` it points at. */
		id: string;
		label: string;
		/** Where the section stands, in a word or two ("2 of 4 on", "Off"). */
		summary?: string;
	};

	let {
		sections,
		label = 'On this page',
		tour,
		children
	}: {
		sections: SettingsSection[];
		/** Names the list for a screen reader. */
		label?: string;
		tour?: string;
		children: Snippet;
	} = $props();

	let seen = $state<string | null>(null);
	const current = $derived(seen ?? sections[0]?.id ?? '');

	// Follow the scroll: the current section is the last one whose top has passed a line a
	// little under the top of the scroll area (the window, or the page panel that scrolls).
	$effect(() => {
		const ids = sections.map((s) => s.id);
		const find = () => {
			let hit: string | null = null;
			for (const id of ids) {
				const el = document.getElementById(id);
				if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.3) hit = id;
			}
			// At the very end of the page the last section may never reach the line.
			const last = document.getElementById(ids[ids.length - 1] ?? '');
			if (last && last.getBoundingClientRect().bottom <= window.innerHeight)
				hit = ids.at(-1) ?? hit;
			seen = hit;
		};
		find();
		document.addEventListener('scroll', find, { passive: true, capture: true });
		window.addEventListener('resize', find, { passive: true });
		return () => {
			document.removeEventListener('scroll', find, { capture: true });
			window.removeEventListener('resize', find);
		};
	});
</script>

<div class="sp">
	<nav class="index" aria-label={label} data-tour={tour}>
		<p class="cap">{label}</p>
		<ul>
			{#each sections as s (s.id)}
				<li>
					<a href="#{s.id}" aria-current={current === s.id ? 'location' : undefined}>
						<span class="l">{s.label}</span>
						{#if s.summary}<span class="s">{s.summary}</span>{/if}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
	<div class="col">
		{@render children()}
	</div>
</div>

<style>
	.sp {
		display: grid;
		gap: var(--s-8);
		min-width: 0;
	}
	.index {
		display: none;
	}
	.col {
		display: grid;
		gap: var(--s-10);
		min-width: 0;
		max-width: var(--measure-wide);
	}
	@media (min-width: 1024px) {
		.sp {
			grid-template-columns: 13.5rem minmax(0, 1fr); /* raw-ok: the section list's own width */
			gap: var(--s-12);
			align-items: start;
		}
		.index {
			display: block;
			position: sticky;
			top: calc(var(--rail-top, 0px) + var(--s-5));
		}
	}
	.cap {
		margin: 0 0 var(--s-2);
		padding-inline: var(--s-3);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--ink3);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-h);
	}
	a {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--btn-h);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		line-height: var(--lh-snug);
		text-decoration: none;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	.s {
		flex: none;
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}
	@media (hover: hover) {
		a:hover {
			background: var(--sf2);
			color: var(--ink);
		}
	}
	a[aria-current] {
		background: var(--sf);
		color: var(--ink);
		font-weight: var(--w-semi);
		box-shadow: var(--elev-flat), var(--ctl-drop);
	}
	a:focus-visible {
		outline-offset: 0;
	}
</style>
