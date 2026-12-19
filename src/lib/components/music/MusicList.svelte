<script lang="ts">
	// The charts, lyrics, recordings and links on a song or a service (DESIGN.md "Music list"). A
	// recording plays here, a picture opens under its row, a PDF or a link opens in a new tab so a
	// recording keeps playing. Open, Print and Download are in the row's menu; a leader's own
	// actions come after them.
	import Icon from '#lib/components/Icon.svelte';
	import { Menu } from '#lib/components/ui/index.js';
	import { expand } from '#lib/motion.js';
	import { KIND_WORDS, musicHref, musicWords, sizeWords, type MusicView } from '#lib/music.js';
	import { player } from '#lib/music-player.svelte.js';
	import { toast } from '#lib/toast.svelte.js';
	import MusicControls from './MusicControls.svelte';

	let {
		files,
		song,
		label,
		more
	}: {
		files: MusicView[];
		/** What the player calls a recording: the song's name, or the service. */
		song: string;
		/** The list's name for a screen reader. */
		label: string;
		/** A leader's actions on one file. */
		more?: (m: MusicView) => { label: string; onselect: () => void; danger?: boolean }[];
	} = $props();

	const ICONS = {
		pdf: 'doc',
		word: 'doc',
		image: 'image',
		audio: 'play',
		link: 'external'
	} as const;
	let shownImage = $state<string | null>(null);

	const words = (m: MusicView) => (m.label === 'other' && m.name ? m.name : musicWords(m));
	const sub = (m: MusicView) =>
		m.kind === 'link'
			? new URL(m.url).hostname.replace(/^www\./, '')
			: m.kind === 'audio'
				? sizeWords(m.size)
				: [KIND_WORDS[m.kind], sizeWords(m.size)].join(', ');

	function print(m: MusicView) {
		const w = window.open(musicHref(m.id), '_blank');
		if (!w) {
			toast.show({
				message: 'Your browser did not open it. Use Download, then print.',
				tone: 'error'
			});
			return;
		}
		// A phone's own viewer may not answer this; its Share menu has Print.
		w.addEventListener('load', () => {
			try {
				w.print();
			} catch {
				// The file is open, and the browser's own Print still works.
			}
		});
	}
	const menu = (m: MusicView) => [
		...(m.kind === 'pdf' || m.kind === 'image'
			? [
					{
						label: 'Open in a new tab',
						onselect: () => void window.open(musicHref(m.id), '_blank', 'noopener')
					},
					{ label: 'Print', onselect: () => print(m) }
				]
			: []),
		...(m.kind === 'link' ? [] : [{ label: 'Download', href: musicHref(m.id, true) }]),
		...(more?.(m) ?? [])
	];

	/** While a row's own controls are on screen the bar is not needed. */
	function watched(node: HTMLElement) {
		let on = false;
		const set = (v: boolean) => {
			if (v !== on) player.inView += v ? 1 : -1;
			on = v;
		};
		const io = new IntersectionObserver(([e]) => set(e.isIntersecting));
		io.observe(node);
		return {
			destroy() {
				io.disconnect();
				set(false);
			}
		};
	}
</script>

{#snippet face(m: MusicView, icon: import('svelte').ComponentProps<typeof Icon>['name'])}
	<span class="ic"><Icon name={icon} size={18} stroke={2.2} /></span>
	<span class="text">
		<span class="words">{words(m)}</span>
		<span class="sub">{sub(m)}</span>
		{#if m.forSong}<span class="sub warn">Added for {m.forSong}</span>{/if}
	</span>
{/snippet}

<ul aria-label={label}>
	{#each files as m (m.id)}
		{@const items = menu(m)}
		{@const on = player.current?.id === m.id}
		<li>
			<div class="row">
				{#if m.kind === 'audio'}
					<button
						type="button"
						class="main"
						aria-label="{on && player.playing ? 'Pause' : 'Play'} {words(m)}, {song}"
						onclick={() => player.toggle({ id: m.id, title: song, words: words(m) })}
					>
						{@render face(m, on && player.playing ? 'pause' : 'play')}
					</button>
				{:else if m.kind === 'image'}
					<button
						type="button"
						class="main"
						aria-expanded={shownImage === m.id}
						onclick={() => (shownImage = shownImage === m.id ? null : m.id)}
					>
						{@render face(m, ICONS[m.kind])}
					</button>
				{:else if m.kind === 'word'}
					<a class="main" href={musicHref(m.id, true)} download>{@render face(m, ICONS[m.kind])}</a>
				{:else}
					<a
						class="main"
						href={m.kind === 'link' ? m.url : musicHref(m.id)}
						target="_blank"
						rel="noreferrer noopener"
					>
						{@render face(m, ICONS[m.kind])}
						<span class="visually-hidden">(opens in a new tab)</span>
					</a>
				{/if}
				{#if items.length}<Menu icon="more" label="More for {words(m)}" {items} />{/if}
			</div>
			{#if on}
				<div class="under" transition:expand><div use:watched><MusicControls /></div></div>
			{/if}
			{#if shownImage === m.id}
				<div class="under" transition:expand>
					<img src={musicHref(m.id)} alt="{words(m)}, {song}" />
				</div>
			{/if}
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
		min-width: 0;
	}
	li {
		min-width: 0;
		border-bottom: 1px solid var(--ln);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-1);
	}
	.main {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
		min-height: var(--row-list);
		padding: var(--s-1) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		text-decoration: none;
		cursor: pointer;
	}
	.main:hover .words {
		text-decoration: underline;
	}
	.main:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: calc(var(--ring-w-2) * -1);
		border-radius: var(--r-sm);
	}
	.ic {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--s-6);
		color: var(--acc);
	}
	.text {
		display: grid;
		min-width: 0;
	}
	.words,
	.sub {
		overflow-wrap: anywhere;
	}
	.words {
		color: var(--acc);
	}
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.warn {
		color: var(--ink);
	}
	.under {
		padding-block-end: var(--s-2);
	}
	img {
		display: block;
		max-width: 100%;
		height: auto;
		border-radius: var(--r-sm);
	}
</style>
