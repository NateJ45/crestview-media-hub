<script lang="ts">
	// A person's avatar: their picture, emblem or coloured initial if they chose one (signed-in
	// team pages only, see face-for.ts), else their initial on a tint. Always sits beside the
	// person's name (then it is decorative); pass `label` only where no name is shown, and it
	// gets that accessible name. `face` overrides the lookup (the editor's live preview);
	// `face={null}` forces the plain initial.
	import { avatarSrc, facePictureId, faceSrc, type Face } from '#lib/profiles.js';
	import { initialOf } from './data-table.js';
	import Emblem from './Emblem.svelte';
	import { faceFor } from './face-for.js';

	let {
		name,
		size = 40,
		label,
		face,
		open = false,
		photoSrc = avatarSrc
	}: {
		name: string;
		size?: 24 | 32 | 40 | 56 | 96;
		label?: string;
		face?: Face | null;
		/** An empty job: a dashed disc with a dash, read as "Open" (never a "?"). */
		open?: boolean;
		/** Where a photo face loads from (default: team avatars; church staff pass their own). */
		photoSrc?: (id: string, size: number) => string;
	} = $props();

	const shown = $derived(open ? null : face === undefined ? faceFor(name) : face);
	const tone = $derived(
		shown && shown.kind !== 'photo' && shown.kind !== 'staff' ? shown.tone : ''
	);
	// A picture that will not load (just removed or hidden) falls back to the initial.
	let broken = $state('');
	const photo = $derived(
		facePictureId(shown) && broken !== facePictureId(shown) ? faceSrc(shown, size, photoSrc) : null
	);
</script>

<span
	class="av s{size}"
	class:toned={tone}
	class:open
	style:--avbg={tone ? `var(--${tone}bg)` : null}
	style:--avink={tone ? `var(--${tone})` : null}
	role={label || open ? 'img' : undefined}
	aria-label={label ?? (open ? 'Open' : undefined)}
	aria-hidden={label || open ? undefined : 'true'}
>
	{#if open}
		<span aria-hidden="true">–</span>
	{:else if photo}
		<!-- The initial sits under the picture: a slow or failed load never shows a blank disc. -->
		<span class="ini">{initialOf(name)}</span>
		<img
			src={photo}
			alt=""
			data-ctx-face
			draggable="false"
			width={size}
			height={size}
			decoding="async"
			onerror={() => (broken = facePictureId(shown))}
		/>
	{:else if shown?.kind === 'emblem'}
		<Emblem id={shown.emblem} />
	{:else}
		{initialOf(name)}
	{/if}
</span>

<style>
	.av {
		flex-shrink: 0;
		display: inline-grid;
		place-items: center;
		overflow: hidden;
		border-radius: var(--r-pill);
		background: var(--avbg, var(--accbg));
		color: var(--avink, var(--acc));
		font-weight: var(--w-bold);
		line-height: var(--lh-none);
		user-select: none;
	}
	.toned {
		box-shadow: inset 0 0 0 var(--ring-w-1h) var(--avink);
	}
	.open {
		background: transparent;
		color: var(--ink2);
		border: var(--ring-w-1h) dashed var(--ln2, var(--ln));
	}
	.ini {
		grid-area: 1 / 1;
	}
	img {
		position: relative;
		width: 100%;
		height: 100%;
		object-fit: cover;
		grid-area: 1 / 1;
	}
	.s24 {
		width: 24px;
		height: 24px;
		font-size: var(--t-xs);
	}
	.s32 {
		width: 32px;
		height: 32px;
		font-size: var(--t-sm);
	}
	.s40 {
		width: 40px;
		height: 40px;
		font-size: var(--t-base);
	}
	.s56 {
		width: 56px;
		height: 56px;
		font-size: var(--t-lg);
	}
	.s96 {
		width: 96px;
		height: 96px;
		font-size: var(--t-xl, 1.75rem);
	}
</style>
