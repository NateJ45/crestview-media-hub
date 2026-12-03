<script lang="ts" module>
	export type MediaChoice = { ref: string; src: string | null; title: string; meta?: string };
</script>

<script lang="ts">
	// A sheet of library pictures or clips to choose from: a thumbnail (a drawn panel when there
	// is none), a description and one line of meta, and a first "none" choice. Each choice is a
	// button the width of the sheet, at least the standard control height, with a visible focus
	// ring and a pressed state; nothing is drag-only. Used by the page editor's pickers.
	import { Sheet } from '#lib/components/ui/index.js';

	let {
		open = $bindable(false),
		title,
		items,
		value,
		none,
		empty,
		onpick
	}: {
		open?: boolean;
		title: string;
		items: MediaChoice[];
		value: string | null;
		none: string;
		empty: string;
		onpick: (ref: string | null) => void;
	} = $props();
</script>

<Sheet bind:open {title}>
	{#if !items.length}<p class="adm-muted">{empty}</p>{/if}
	<ul class="choices">
		<li>
			<button type="button" class="choice" aria-pressed={!value} onclick={() => onpick(null)}>
				<span class="thumb" aria-hidden="true"></span>
				<span>{none}</span>
			</button>
		</li>
		{#each items as c (c.ref)}
			<li>
				<button
					type="button"
					class="choice"
					aria-pressed={value === c.ref}
					onclick={() => onpick(c.ref)}
				>
					{#if c.src}
						<img class="thumb" src={c.src} alt="" width="120" height="80" loading="lazy" />
					{:else}
						<span class="thumb" aria-hidden="true"></span>
					{/if}
					<span class="what">
						<span>{c.title}</span>
						{#if c.meta}<span class="meta">{c.meta}</span>{/if}
					</span>
				</button>
			</li>
		{/each}
	</ul>
</Sheet>

<style>
	.choices {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.choice {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--btn-h);
		padding: var(--s-2);
		border: 2px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: border-color var(--dur-1) var(--press);
	}
	.choice:hover {
		border-color: var(--ink3);
	}
	.choice[aria-pressed='true'] {
		border-color: var(--acc);
		background: var(--accbg);
		font-weight: var(--w-bold);
	}
	.choice:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.thumb {
		width: 120px;
		height: 80px;
		flex-shrink: 0;
		object-fit: cover;
		border-radius: var(--r-sm);
		background: repeating-linear-gradient(135deg, var(--sf2) 0 10px, var(--ln) 10px 12px);
	}
	img.thumb {
		background: var(--sf2);
	}
	.what {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
	}
	@media (prefers-reduced-motion: reduce) {
		.choice {
			transition: none;
		}
	}
</style>
