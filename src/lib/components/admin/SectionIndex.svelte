<script module lang="ts">
	export type IndexSection = {
		id: string;
		label: string;
		/** A few words on the index entry and the phone bar: "3 on", "2 of 3 set". */
		summary?: string;
		/** Something in this section was edited and not saved yet: "Changed" is shown. */
		changed?: boolean;
		/** A refusal sits inside this section: it opens by itself so the message is seen. */
		problem?: boolean;
	};
</script>

<script lang="ts">
	// A long settings page cut into sections (audit M12). From 1024px: a sticky index on the left
	// (each entry a button with a few words and "Changed") and only the chosen section on the right.
	// Below 1024px: the sections are a list of folds, the first one open. Every section stays
	// mounted inside the one form (the hidden ones are display:none), so a change typed in a
	// closed section is kept and still saved. In-page `#links` into a section open it.
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import type { TransitionConfig } from 'svelte/transition';
	import Icon from '../Icon.svelte';
	import Badge from '../ui/Badge.svelte';
	import { expand } from '#lib/motion.js';

	let {
		sections,
		current = $bindable(''),
		label = 'Sections',
		titled = true,
		tour,
		section
	}: {
		sections: IndexSection[];
		/** The section id shown on a wide screen. Empty or unknown means the first. */
		current?: string;
		/** Names the index for a screen reader ("Sections of this card"). */
		label?: string;
		/** Draw the section's name as a heading above it on a wide screen. Turn off when the
		 * section's content already carries its own headings. */
		titled?: boolean;
		/** A `data-tour` key for the whole index-plus-sections block. */
		tour?: string;
		section: Snippet<[IndexSection]>;
	} = $props();

	const uid = $props.id();
	const cur = $derived(sections.some((s) => s.id === current) ? current : (sections[0]?.id ?? ''));
	let opened = $state<string[]>(untrack(() => (sections[0] ? [sections[0].id] : [])));
	let seenBad = '';
	let root: HTMLElement | undefined = $state();
	const bodies: Record<string, HTMLElement> = {};
	const moving = new Set<string>();

	// The first section starts open on a phone.
	onMount(() => {
		if (location.hash) void reveal(location.hash);
	});

	// A refusal inside a closed section opens it.
	$effect(() => {
		const bad = sections.find((s) => s.problem);
		const key = bad?.id ?? '';
		if (key === seenBad) return;
		seenBad = key;
		if (!bad) return;
		current = bad.id;
		if (!opened.includes(bad.id)) opened = [...opened, bad.id];
	});

	function reg(node: HTMLElement, id: string) {
		bodies[id] = node;
		return {
			destroy() {
				delete bodies[id];
			}
		};
	}

	const camel = (p: string) => p.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
	// The `expand` motion (motion.ts) played by hand, because the content must stay mounted.
	async function glide(node: HTMLElement | undefined, closing: boolean): Promise<void> {
		if (!node || getComputedStyle(node).display === 'none') return;
		const cfg = expand(node) as TransitionConfig;
		if (!cfg.css) return;
		const ease = cfg.easing ?? ((x: number) => x);
		const steps = 8;
		const frames = Array.from({ length: steps + 1 }, (_, i) => {
			const p = closing ? 1 - i / steps : i / steps;
			const t = ease(p);
			const out: Record<string, string> = {};
			for (const decl of cfg.css!(t, 1 - t).split(';')) {
				const [k, v] = decl.split(':');
				if (k?.trim() && v?.trim()) out[camel(k.trim())] = v.trim();
			}
			return out;
		});
		try {
			await node.animate(frames, { duration: cfg.duration ?? 220, easing: 'linear' }).finished;
		} catch {
			/* cancelled: the state change that follows is enough */
		}
	}

	async function fold(id: string) {
		if (moving.has(id)) return;
		moving.add(id);
		if (opened.includes(id)) {
			await glide(bodies[id], true);
			opened = opened.filter((x) => x !== id);
		} else {
			opened = [...opened, id];
			current = id;
			await tick();
			await glide(bodies[id], false);
		}
		moving.delete(id);
	}

	function target(hash: string) {
		let id = '';
		try {
			id = decodeURIComponent(hash.slice(1));
		} catch {
			return null;
		}
		const el = id ? document.getElementById(id) : null;
		const sec = el?.closest<HTMLElement>('[data-si]');
		if (!el || !sec || !root?.contains(sec)) return null;
		return { el, id: sec.dataset.si as string };
	}

	async function reveal(hash: string): Promise<boolean> {
		const t = target(hash);
		if (!t) return false;
		current = t.id;
		if (!opened.includes(t.id)) opened = [...opened, t.id];
		await tick();
		t.el.scrollIntoView({ block: 'start' });
		return true;
	}

	function onClick(e: MouseEvent) {
		if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
		const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href^="#"]');
		const hash = a?.getAttribute('href');
		if (!hash || hash.length < 2 || !target(hash)) return;
		e.preventDefault();
		void reveal(hash);
	}
</script>

<svelte:window onclick={onClick} onhashchange={() => reveal(location.hash)} />

<div class="si" bind:this={root} data-tour={tour}>
	<nav class="index" aria-label={label}>
		<ul>
			{#each sections as s (s.id)}
				<li>
					<button
						type="button"
						class="entry"
						aria-current={s.id === cur ? 'true' : undefined}
						onclick={() => (current = s.id)}
					>
						<span class="name">{s.label}</span>
						{#if s.summary || s.changed}
							<span class="meta">
								{#if s.summary}<span>{s.summary}</span>{/if}
								{#if s.changed}<Badge tone="info">Changed</Badge>{/if}
							</span>
						{/if}
					</button>
				</li>
			{/each}
		</ul>
	</nav>

	<div class="secs">
		{#each sections as s (s.id)}
			{@const open = opened.includes(s.id)}
			<section
				class="sec"
				data-si={s.id}
				data-cur={s.id === cur ? '' : undefined}
				data-open={open ? '' : undefined}
				aria-label={s.label}
			>
				<h2 class="head">
					<button
						type="button"
						class="bar"
						aria-expanded={open}
						aria-controls="{uid}-{s.id}"
						onclick={() => fold(s.id)}
					>
						<span class="words">
							<span class="name">{s.label}</span>
							{#if s.summary}<span class="sum">{s.summary}</span>{/if}
						</span>
						{#if s.changed}<Badge tone="info">Changed</Badge>{/if}
						<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
					</button>
				</h2>
				<div class="body" id="{uid}-{s.id}" use:reg={s.id}>
					{#if titled}<h2 class="dhead">{s.label}</h2>{/if}
					{@render section(s)}
				</div>
			</section>
		{/each}
	</div>
</div>

<style>
	.si {
		display: block;
		min-width: 0;
	}
	.index {
		display: none;
	}
	.secs {
		display: block;
		min-width: 0;
		border-bottom: var(--ring-w-1) solid var(--ln);
	}
	.sec {
		min-width: 0;
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.head {
		margin: 0;
		font: inherit;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-1);
		border: 0;
		border-radius: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: background-color var(--dur-1) var(--ease-out);
	}
	.bar:active {
		background: var(--sf2);
	}
	.bar:focus-visible,
	.entry:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.words {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.bar .name {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.sum {
		overflow: hidden;
		color: var(--ink2);
		font-size: var(--t-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chev {
		display: inline-flex;
		flex: none;
		color: var(--ink3);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.sec[data-open] .chev {
		transform: rotate(90deg);
	}
	.body {
		display: none;
		padding: var(--s-2) 0 var(--s-5);
		min-width: 0;
	}
	.sec[data-open] .body {
		display: block;
	}
	.dhead {
		display: none;
	}

	@media (min-width: 1024px) {
		.si {
			display: grid;
			grid-template-columns: minmax(13rem, 17rem) minmax(0, 1fr);
			gap: var(--gutter);
			align-items: start;
		}
		.index {
			display: block;
			/* Stays in view while a long section scrolls, clear of the sticky editor bar above it
			   (the same offset `EditorFrame`'s side column uses). */
			position: sticky;
			top: calc(var(--rail-top, 0px) + var(--editor-top, 64px) + var(--s-4));
		}
		.index ul {
			margin: 0;
			padding: 0;
			list-style: none;
			display: grid;
			gap: var(--s-1);
		}
		.entry {
			display: grid;
			gap: var(--s-h);
			width: 100%;
			min-height: var(--row-list);
			padding: var(--s-2) var(--s-3);
			border: 0;
			border-inline-start: var(--s-1) solid transparent;
			border-radius: var(--r-sm);
			background: transparent;
			color: var(--ink);
			font: inherit;
			text-align: left;
			cursor: pointer;
			transition:
				background-color var(--dur-1) var(--ease-out),
				border-color var(--dur-1) var(--ease-out);
		}
		.entry:hover {
			background: var(--sf2);
		}
		.entry[aria-current='true'] {
			background: var(--accbg);
			border-inline-start-color: var(--acc);
		}
		.entry .name {
			font-size: var(--t-base);
			font-weight: var(--w-semi);
		}
		.meta {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--s-1) var(--s-2);
			color: var(--ink2);
			font-size: var(--t-sm);
		}
		.secs {
			border-bottom: 0;
		}
		.sec {
			display: none;
			border-top: 0;
			animation: si-in var(--dur-2) var(--ease-out);
		}
		.sec[data-cur] {
			display: block;
		}
		.head {
			display: none;
		}
		.body,
		.sec[data-open] .body {
			display: block;
			max-width: 64rem;
			padding: 0;
		}
		.dhead {
			display: block;
			margin: 0 0 var(--s-4);
			font-size: var(--t-lg);
			font-weight: var(--w-bold);
		}
	}
	@keyframes si-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sec {
			animation: none;
		}
		.chev,
		.bar,
		.entry {
			transition: none;
		}
	}
</style>
