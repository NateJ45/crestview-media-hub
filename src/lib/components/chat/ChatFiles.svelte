<script lang="ts">
	// A message's files (build A2, DESIGN.md "Files in chat"). Pictures first, as a mosaic: one alone
	// keeps its shape, two sit side by side, three are one tall and two stacked, four a square,
	// more than four show four with "+N" on the last. Each tile opens the room's picture viewer.
	// Then every other file as one row: its kind's icon and word, the name, its size, and a
	// Download button; audio and video play in the row (native controls, keyboard reachable, no
	// autoplay), a PDF also opens in a new tab. Voice messages draw as `VoiceNote`. Files are only
	// ever served by the hub, so a hidden message's files disappear with it.
	import { FILE_KIND_WORDS, fileLabel, sizeWords, type ChatFileView } from '#lib/chat-attach.js';
	import Icon from '../Icon.svelte';
	import VoiceNote from './VoiceNote.svelte';

	let {
		files,
		who,
		onopen,
		ontranscript
	}: {
		files: ChatFileView[];
		/** The writer's first name, for the pictures' words. */
		who: string;
		onopen?: (id: string, from: HTMLElement) => void;
		ontranscript?: (
			id: string
		) => Promise<{ ok: true; text: string } | { ok: false; message: string }>;
	} = $props();

	const pics = $derived(files.filter((f) => f.kind === 'picture'));
	const voice = $derived(files.filter((f) => f.kind === 'voice'));
	const rest = $derived(files.filter((f) => f.kind !== 'picture' && f.kind !== 'voice'));
	const shown = $derived(pics.slice(0, 4));
	const more = $derived(pics.length - shown.length);
	const ratio = (f: ChatFileView) =>
		f.width > 0 && f.height > 0 ? Math.min(2, Math.max(0.6, f.width / f.height)) : 4 / 3;
</script>

{#if pics.length}
	<div
		class="mosaic"
		data-n={Math.min(4, pics.length)}
		style:aspect-ratio={pics.length === 1 ? ratio(pics[0]) : undefined}
		role="group"
		aria-label={pics.length === 1 ? `Picture from ${who}` : `${pics.length} pictures from ${who}`}
	>
		{#each shown as f, i (f.id)}
			<button
				type="button"
				class="tile"
				aria-label={more && i === 3
					? `Open pictures, ${more} more`
					: `Open picture ${i + 1} of ${pics.length}`}
				onclick={(e) => onopen?.(f.id, e.currentTarget)}
			>
				<img src={f.url} alt="" loading="lazy" decoding="async" />
				{#if more && i === 3}<span class="more" aria-hidden="true">+{more}</span>{/if}
			</button>
		{/each}
	</div>
{/if}

{#each voice as f (f.id)}
	<VoiceNote file={f} {ontranscript} />
{/each}

{#if rest.length}
	<ul class="rows">
		{#each rest as f (f.id)}
			{@const k = FILE_KIND_WORDS[f.kind]}
			<li class="row" class:media={f.kind === 'video' || f.kind === 'audio'}>
				{#if f.kind === 'video'}
					<!-- svelte-ignore a11y_media_has_caption -->
					<video
						class="player"
						src={f.url}
						controls
						preload="metadata"
						playsinline
						aria-label={fileLabel(f)}
					></video>
				{/if}
				<div class="line">
					<span class="ic" aria-hidden="true"><Icon name={k.icon} size={20} /></span>
					<span class="words">
						<span class="name">{f.name}</span>
						<span class="meta">{k.word} · {sizeWords(f.bytes)}</span>
					</span>
					{#if f.mime === 'application/pdf'}
						<a class="act" href={f.url} target="_blank" rel="noopener" aria-label="Open {f.name}">
							<Icon name="external" size={18} />
						</a>
					{/if}
					<a class="act" href={f.download} download={f.name} aria-label="Download {fileLabel(f)}">
						<Icon name="download" size={18} />
					</a>
				</div>
				{#if f.kind === 'audio'}
					<audio class="audio" src={f.url} controls preload="none" aria-label={fileLabel(f)}
					></audio>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	/* The mosaic: a grid with a hairline gap, rounded as one picture. */
	.mosaic {
		display: grid;
		gap: var(--s-h);
		width: min(100%, calc(var(--s-16) * 5));
		margin-block: var(--s-1);
		overflow: hidden;
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.mosaic[data-n='2'] {
		grid-template-columns: 1fr 1fr;
		aspect-ratio: 2 / 1;
	}
	.mosaic[data-n='3'] {
		grid-template-columns: 2fr 1fr;
		grid-template-rows: 1fr 1fr;
		aspect-ratio: 3 / 2;
	}
	.mosaic[data-n='3'] .tile:first-child {
		grid-row: span 2;
	}
	.mosaic[data-n='4'] {
		grid-template-columns: 1fr 1fr;
		grid-template-rows: 1fr 1fr;
		aspect-ratio: 1;
	}
	.tile {
		position: relative;
		min-width: 0;
		min-height: 0;
		padding: 0;
		border: 0;
		background: var(--sf2);
		cursor: zoom-in;
	}
	.tile img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.tile:hover img {
		transform: scale(1.02); /* raw-ok: a hover nudge inside the clipped tile */
	}
	.more {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		background: color-mix(in srgb, var(--black) 55%, transparent);
		color: var(--white);
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
	}
	.tile:focus-visible,
	.act:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -3px; /* raw-ok: inside the clipped mosaic */
	}

	/* Other files: one row each, icon, words, actions; players under the line. */
	.rows {
		display: grid;
		gap: var(--s-1);
		margin: var(--s-1) 0 0;
		padding: 0;
		list-style: none;
		width: min(100%, calc(var(--s-16) * 6));
	}
	.row {
		display: grid;
		gap: var(--s-1);
		padding: var(--s-2);
		border-radius: var(--r-sm);
		background: var(--card);
		box-shadow: var(--ring);
	}
	.line {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.ic {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--input-h);
		height: var(--input-h);
		border-radius: var(--r-sm);
		background: var(--accbg);
		color: var(--acc);
	}
	.words {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.name {
		overflow: hidden;
		font-weight: var(--w-medium);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.act {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--input-h);
		height: var(--input-h);
		border-radius: var(--r-pill);
		color: var(--ink);
		transition: background var(--dur-1) var(--ease-out);
	}
	.act:hover {
		background: var(--sf2);
	}
	.player {
		display: block;
		width: 100%;
		max-height: calc(var(--s-16) * 5);
		border-radius: var(--r-sm);
		background: var(--black);
	}
	.audio {
		width: 100%;
		height: var(--input-h);
	}
	@media (prefers-reduced-motion: reduce) {
		.tile img,
		.act {
			transition: none;
		}
		.tile:hover img {
			transform: none;
		}
	}
</style>
