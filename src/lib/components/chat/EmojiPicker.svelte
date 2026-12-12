<script lang="ts">
	// The emoji picker: a popover above its button from 1024px, a Sheet below. A search field
	// (short names and extra words), a row of category buttons that scroll the grid to a sticky
	// heading, Recent and Team rows first, then the Unicode groups (default tone only). The grid is
	// 8 columns of buttons named by their short name, with arrow-key roving focus. Esc closes and
	// focus goes back to where it was. The parent decides what a pick does.
	// `inline` (build A1, the message bar's picker): drawn in place inside `ChatPicker`, Team first,
	// then Frequently used (D1, most used first), then the groups, with the jump strip at the foot.
	// A pick there leaves the picker open so several emoji can go in.
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { EMOJI_GROUPS, TONE_NAMES, takesTone, withTone } from '#lib/chat-emoji-data.js';
	import type { ChatPrefs } from '#lib/chat-prefs.js';
	import { savePrefs } from '#lib/chat-me.js';
	import type { Shelf } from '#lib/chat-ui.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import Icon from '../Icon.svelte';
	import Field from '../ui/Field.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import EmojiGlyph from './EmojiGlyph.svelte';

	let {
		open = $bindable(false),
		anchor = null,
		onpick,
		inline = false
	}: {
		open?: boolean;
		/** The button it hangs from (wide screens): the popover sits above it. */
		anchor?: HTMLElement | null;
		onpick: (emoji: string) => void;
		/** Drawn in place (inside the message bar's picker), not as its own popover or sheet. */
		inline?: boolean;
	} = $props();

	const uid = $props.id();
	const shelf = $derived(page.data.shelf as Shelf | undefined);
	const recent = $derived(
		((inline ? page.data.frequentEmoji : page.data.recentEmoji) as string[] | undefined) ?? []
	);

	interface Item {
		value: string;
		label: string;
	}
	interface Section {
		id: string;
		label: string;
		items: Item[];
	}

	// Skin tone (0 plain, 1 to 5): the saved choice, shown at once while the save is in flight.
	let toneNow = $state<number | null>(null);
	const tone = $derived(
		toneNow ?? (page.data.chatMe as { prefs?: ChatPrefs } | undefined)?.prefs?.skinTone ?? 0
	);
	function setTone(n: number) {
		toneNow = n;
		void savePrefs({ skinTone: n });
	}
	const TONE_SWATCH = ['#ffc83d', '#f7d8bd', '#e6b98f', '#c18e63', '#8d5a3a', '#5a3a28']; // raw-ok: skin tone swatches, data
	// The emoji under the pointer or focus, shown large at the foot.
	let hot = $state<Item | null>(null);
	const hotName = $derived(
		hot
			? /^:.+:$/.test(hot.value)
				? hot.value
				: `:${hot.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}:`
			: ''
	);
	function toned(ch: string) {
		return withTone(ch, tone);
	}

	let q = $state('');
	let wide = $state(false);
	let pop = $state<HTMLElement>();
	let scroller = $state<HTMLElement>();
	let pos = $state<{ left: number; top?: number; bottom?: number }>({ left: 0 });
	let opener: Element | null = null;

	onMount(() => {
		const mql = matchMedia('(min-width: 1024px)');
		wide = mql.matches;
		const on = () => (wide = mql.matches);
		mql.addEventListener('change', on);
		return () => mql.removeEventListener('change', on);
	});

	const teamItems = $derived<Item[]>(
		(shelf?.emoji ?? []).map((e) => ({ value: `:${e.code}:`, label: e.label || e.code }))
	);
	const recentItems = $derived<Item[]>(
		recent.map((v) => {
			const c = /^:([a-z0-9_]{2,24}):$/.exec(v)?.[1];
			const hit = c ? teamItems.find((t) => t.value === v) : undefined;
			let label = hit?.label ?? c;
			if (!label) {
				for (const g of EMOJI_GROUPS) for (const it of g.items) if (it[0] === v) label = it[1];
			}
			return { value: v, label: label ?? v };
		})
	);

	const sections = $derived.by<Section[]>(() => {
		const needle = q.trim().toLowerCase();
		if (needle) {
			const out: Item[] = [];
			for (const t of teamItems) if (t.label.toLowerCase().includes(needle)) out.push(t);
			for (const g of EMOJI_GROUPS)
				for (const [ch, name, words] of g.items)
					if (`${name} ${words}`.includes(needle)) out.push({ value: toned(ch), label: name });
			return [{ id: 'results', label: 'Results', items: out }];
		}
		const s: Section[] = [];
		if (inline) {
			if (teamItems.length) s.push({ id: 'team', label: 'Team emoji', items: teamItems });
			if (recentItems.length)
				s.push({ id: 'recent', label: 'Frequently used', items: recentItems });
		} else {
			if (recentItems.length) s.push({ id: 'recent', label: 'Recent', items: recentItems });
			if (teamItems.length) s.push({ id: 'team', label: 'Team', items: teamItems });
		}
		for (const g of EMOJI_GROUPS)
			s.push({
				id: g.id,
				label: g.label,
				items: g.items.map(([ch, name]) => ({ value: toned(ch), label: name }))
			});
		return s;
	});

	function place() {
		if (!anchor) return;
		const r = anchor.getBoundingClientRect();
		const w = Math.min(pop?.offsetWidth || 320, window.innerWidth - 16);
		const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
		const h = pop?.offsetHeight || 352;
		pos =
			r.top > h + 16
				? { left, bottom: window.innerHeight - r.top + 8 }
				: { left, top: Math.min(r.bottom + 8, window.innerHeight - h - 8) };
	}

	$effect(() => {
		if (!open) return;
		opener = document.activeElement;
		q = '';
	});

	// Wide: show the popover once its element exists, then put focus in the search field.
	$effect(() => {
		if (!open || !wide || !pop) return;
		place();
		if (!pop.matches(':popover-open')) pop.showPopover();
		void tick().then(() => document.getElementById(`${uid}-q`)?.focus());
	});

	function closed() {
		if (!open) return;
		open = false;
		if (opener instanceof HTMLElement) opener.focus();
	}

	// Shift+click keeps the picker open, to add several reactions in a row.
	function pick(v: string, keep = false) {
		onpick(v);
		if (inline || keep) return;
		open = false;
		if (opener instanceof HTMLElement) opener.focus();
	}

	function buttons(): HTMLButtonElement[] {
		return scroller ? [...scroller.querySelectorAll<HTMLButtonElement>('button.e')] : [];
	}

	function go(e: KeyboardEvent) {
		const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
		if (!keys.includes(e.key)) return;
		const all = buttons();
		const cur = (e.target as HTMLElement).closest('button.e') as HTMLButtonElement | null;
		const i = cur ? all.indexOf(cur) : -1;
		if (i < 0 || !cur) return;
		e.preventDefault();
		let next: HTMLButtonElement | undefined;
		if (e.key === 'ArrowLeft') next = all[i - 1];
		else if (e.key === 'ArrowRight') next = all[i + 1];
		else if (e.key === 'Home') next = all[0];
		else if (e.key === 'End') next = all.at(-1);
		else {
			const c = cur.getBoundingClientRect();
			const down = e.key === 'ArrowDown';
			const rows = all
				.map((b) => ({ b, r: b.getBoundingClientRect() }))
				.filter(({ r }) => (down ? r.top > c.bottom - 1 : r.bottom < c.top + 1));
			if (rows.length) {
				const edge = down
					? Math.min(...rows.map(({ r }) => r.top))
					: Math.max(...rows.map(({ r }) => r.top));
				const row = rows.filter(({ r }) => Math.abs(r.top - edge) < 2);
				row.sort((a, b) => Math.abs(a.r.left - c.left) - Math.abs(b.r.left - c.left));
				next = row[0]?.b;
			}
		}
		if (!next) return;
		for (const b of all) b.tabIndex = -1;
		next.tabIndex = 0;
		next.focus();
	}

	function to(id: string) {
		const el = scroller?.querySelector<HTMLElement>(`[data-sec="${id}"]`);
		el?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
	}

	const cat = $derived(
		sections.length === 1 && sections[0].id === 'results'
			? []
			: sections.map((s) => ({
					id: s.id,
					label: s.label,
					glyph: EMOJI_GROUPS.find((g) => g.id === s.id)?.items[0][0] ?? null
				}))
	);
</script>

{#snippet body()}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div class="picker" role="group" aria-label="Emoji" onkeydown={go}>
		<div class="search">
			<Field
				id="{uid}-q"
				label="Search emoji"
				type="search"
				hideLabel
				bind:value={q}
				placeholder="Search emoji"
			/>
		</div>
		{#if cat.length && !inline}
			<div class="cats" role="group" aria-label="Categories">
				{#each cat as c (c.id)}
					<button type="button" class="cat" aria-label={c.label} onclick={() => to(c.id)}>
						{#if c.glyph}<span aria-hidden="true">{c.glyph}</span>
						{:else if c.id === 'recent'}<Icon name="clock" size={18} />
						{:else}<Icon name="team" size={18} />{/if}
					</button>
				{/each}
			</div>
		{/if}
		<div class="tones" role="radiogroup" aria-label="Skin tone">
			<span class="tl" aria-hidden="true">Skin tone</span>
			{#each TONE_NAMES as tn, n (tn)}
				<button
					type="button"
					class="tone"
					role="radio"
					aria-checked={tone === n}
					aria-label={tn}
					title={tn}
					onclick={() => setTone(n)}
				>
					<span class="sw" style:background={TONE_SWATCH[n]}></span>
				</button>
			{/each}
		</div>
		<div class="scroll" bind:this={scroller}>
			{#each sections as s (s.id)}
				<section data-sec={s.id} aria-label={s.label}>
					<h3 class="h">{s.label}</h3>
					{#if s.items.length}
						<div class="grid">
							{#each s.items as it, n (s.id + it.value)}
								<button
									type="button"
									class="e"
									aria-label={it.label}
									tabindex={n === 0 && s === sections[0] ? 0 : -1}
									onclick={(e) => pick(it.value, e.shiftKey)}
									onpointerenter={() => (hot = it)}
									onfocus={() => (hot = it)}
								>
									<EmojiGlyph value={it.value} />
								</button>
							{/each}
						</div>
					{:else}
						<p class="none">No emoji match that. Try another word.</p>
					{/if}
				</section>
			{/each}
		</div>
		<div class="preview" aria-hidden="true">
			{#if hot}
				<span class="big"><EmojiGlyph value={hot.value} /></span>
				<span class="pn">{hotName}</span>
			{:else}
				<span class="pn">Point at an emoji to see its name.</span>
			{/if}
		</div>
		{#if cat.length && inline}
			<div class="cats foot" role="group" aria-label="Jump to a group">
				{#each cat as c (c.id)}
					<button type="button" class="cat" aria-label={c.label} onclick={() => to(c.id)}>
						{#if c.glyph}<span aria-hidden="true">{c.glyph}</span>
						{:else if c.id === 'recent'}<Icon name="clock" size={18} />
						{:else}<Icon name="team" size={18} />{/if}
					</button>
				{/each}
			</div>
		{/if}
	</div>
{/snippet}

{#if inline}
	{@render body()}
{/if}

{#if open && !inline}
	{#if wide}
		<div
			bind:this={pop}
			class="pop"
			popover="auto"
			style:left="{pos.left}px"
			style:top={pos.top !== undefined ? `${pos.top}px` : 'auto'}
			style:bottom={pos.bottom !== undefined ? `${pos.bottom}px` : 'auto'}
			ontoggle={(e) => e.newState === 'closed' && closed()}
		>
			{@render body()}
		</div>
	{:else}
		<Sheet bind:open title="Emoji" size="tall">
			{@render body()}
		</Sheet>
	{/if}
{/if}

<style>
	.pop {
		position: fixed;
		inset: auto;
		margin: 0;
		padding: 0;
		width: calc(var(--s-16) * 5);
		height: calc(var(--s-16) * 5.5);
		max-width: calc(100vw - var(--s-4));
		max-height: calc(100dvh - var(--s-4));
		overflow: hidden;
		border: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		z-index: var(--z-popover);
	}
	.picker {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}
	.pop .picker {
		padding: var(--s-2);
	}
	.search {
		flex: none;
	}
	.cats {
		flex: none;
		display: flex;
		gap: var(--s-1);
		padding: var(--s-2) 0;
		overflow-x: auto;
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the category row */
	}
	.cats.foot {
		padding: var(--s-1) 0 0;
		border-top: 1px solid var(--ln); /* raw-ok: a hairline over the jump strip */
		border-bottom: 0;
	}
	.cat {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		font-size: var(--t-md);
		cursor: pointer;
	}
	.cat:hover {
		background: var(--sf2);
	}
	.tones {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-h);
		padding: var(--s-1) 0;
	}
	.tl {
		margin-inline-end: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.tone {
		display: grid;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		cursor: pointer;
	}
	.sw {
		width: var(--s-5);
		height: var(--s-5);
		border-radius: var(--r-pill);
		border: 1px solid var(--ln); /* raw-ok: a hairline around the swatch */
	}
	.tone[aria-checked='true'] .sw {
		box-shadow:
			0 0 0 2px var(--sf),
			0 0 0 4px var(--acc); /* raw-ok: the chosen ring, drawn off the swatch */
	}
	.tone:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: ring just outside the swatch */
	}
	.preview {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--s-10);
		padding: var(--s-1) var(--s-1) 0;
		border-top: 1px solid var(--ln); /* raw-ok: a hairline over the preview strip */
	}
	.big {
		font-size: var(--t-2xl);
		line-height: 1; /* raw-ok: one glyph tall, not text */
	}
	.pn {
		min-width: 0;
		overflow: hidden;
		color: var(--ink2);
		font-size: var(--t-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.scroll {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.h {
		position: sticky;
		top: 0;
		z-index: var(--z-sticky);
		margin: 0;
		padding: var(--s-2) var(--s-1);
		background: var(--sf);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(8, 1fr);
	}
	.e {
		display: grid;
		place-items: center;
		width: 100%;
		height: var(--input-h);
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		font-size: var(--t-lg);
		cursor: pointer;
	}
	.e:hover {
		background: var(--sf2);
	}
	.cat:focus-visible,
	.e:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -2px; /* raw-ok: the ring sits inside a tight grid cell */
	}
	.none {
		margin: 0;
		padding: var(--s-3) var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (pointer: coarse) {
		.e {
			height: var(--tap);
		}
		.tone {
			width: var(--tap);
			height: var(--tap);
		}
		.cat {
			width: var(--tap);
			height: var(--tap);
		}
	}
</style>
