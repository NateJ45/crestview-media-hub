<script lang="ts">
	// For signed-in editors only (PublicShell draws it behind `canEditPages`): one pill that opens the
	// page editor on the section being read, so changing a word never starts with a hunt through a
	// list. Highlight the words that are wrong, with a mouse or a finger, and it takes you to the very
	// field that holds them. It follows the page the way the Dock's marker does (`currentSection`).
	// DESIGN.md "Page editor", Edit from the page.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import type { PageMeta } from '#lib/blocks/types.js';
	import { currentSection, editHref, pickedWords } from './helpers.js';

	let { slug }: { slug: string } = $props();

	const ids = $derived(
		((page.data.meta as PageMeta | undefined)?.blocks ?? [])
			.filter((b) => !b.hidden)
			.map((b) => b.id)
	);
	let here = $state('');
	let heading = $state('');
	/** Words the editor has highlighted on the page, and the section they are in. */
	let picked = $state<{ words: string; section: string } | null>(null);

	let pill = $state<HTMLAnchorElement>();
	/** The foot has come up to the pill. It is no section of the page, and its links stay clear. */
	let closing = $state(false);

	let frame = 0;
	function measure() {
		frame = 0;
		const foot = document.querySelector('footer.foot');
		// A page with nothing to scroll keeps its pill: there is no other way to reach it.
		closing =
			!!foot &&
			!!pill &&
			scrollY > 0 &&
			foot.getBoundingClientRect().top < pill.getBoundingClientRect().bottom;
		const tops = ids.flatMap((id) => {
			const el = document.getElementById(id);
			return el ? [{ id, top: el.getBoundingClientRect().top }] : [];
		});
		// At the very top it is the page top, even a short one with the next section already in view.
		const next = (scrollY > 0 && currentSection(tops, innerHeight)) || tops[0]?.id || '';
		if (next === here) return;
		here = next;
		heading = document.getElementById(next)?.querySelector('h1, h2')?.textContent?.trim() ?? '';
	}
	const onscroll = () => (frame ||= requestAnimationFrame(measure));
	function onselectionchange() {
		const s = getSelection();
		const at = s?.anchorNode instanceof Element ? s.anchorNode : s?.anchorNode?.parentElement;
		const section = ids.find((id) => at?.closest(`#${CSS.escape(id)}`)) ?? '';
		const words = section ? pickedWords(String(s)) : '';
		picked = words ? { words, section } : null;
	}
	onMount(() => () => cancelAnimationFrame(frame));
	$effect(() => {
		void ids;
		here = '';
		onscroll();
	});
</script>

<svelte:window {onscroll} onresize={onscroll} />
<svelte:document {onselectionchange} />

<!-- Pressing it must not clear the highlight before the link is followed. -->
<a
	bind:this={pill}
	class="here"
	class:closing={closing && !picked}
	class:picked
	href={picked ? editHref(slug, picked.section, picked.words) : editHref(slug, here)}
	onpointerdown={(e) => picked && e.preventDefault()}
>
	<Icon name="edit" size={18} />
	<span class="w">
		{#if picked}Edit these words{:else}Edit this section{#if heading}<span class="of">
					: {heading}
				</span>{/if}{/if}
	</span>
</a>

<style>
	.here {
		position: fixed;
		z-index: var(--z-dock);
		right: var(--pub-gutter);
		bottom: max(var(--s-3), env(safe-area-inset-bottom));
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		max-width: 18rem;
		min-height: calc(var(--tap) + var(--s-2));
		padding: 0 var(--s-4);
		border-radius: var(--r-pill);
		background: var(--chrome);
		color: var(--white);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
	}
	.here :global(svg) {
		flex: none;
	}
	.w {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.here:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.here.closing:not(:focus-visible) {
		visibility: hidden;
	}
	/* Phones and tablets: the Dock has the bottom edge and the page's main button sits just above it,
	   so this is a round pencil under the corner's button, and its name still says the section. While
	   words are highlighted it is "Edit these words" in full, above the Dock: by the thumb, and clear
	   of the words and of the phone's own Copy menu. */
	@media (max-width: 1023.98px) {
		.here {
			bottom: var(--dock-clear);
		}
		.here:not(.picked) {
			top: var(--topline-h);
			bottom: auto;
			justify-content: center;
			width: calc(var(--tap) + var(--s-2));
			padding: 0;
		}
		.here:not(.picked) .w {
			position: absolute;
			width: 1px;
			height: 1px;
			clip-path: inset(50%);
		}
	}
	@media print {
		.here {
			display: none;
		}
	}
</style>
