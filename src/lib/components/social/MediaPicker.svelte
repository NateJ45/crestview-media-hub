<script lang="ts">
	// The pictures and clips a post carries: the picked list (hidden `media` inputs for the
	// form) and the sheet to pick from. Only the media library's items; clearing happens there.
	import { Badge, Button, Hidden, Sheet } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';

	type Choice = { id: string; video: boolean; ready: boolean; thumb: string | null; label: string };

	let {
		media = $bindable(),
		choices,
		picked
	}: { media: string[]; choices: Choice[]; picked: Choice[] } = $props();

	let picking = $state(false);

	const choiceOf = (id: string): Choice =>
		choices.find((c) => c.id === id) ??
		picked.find((c) => c.id === id) ?? {
			id,
			video: false,
			ready: false,
			thumb: null,
			label: id
		};
	const toggle = (id: string) => {
		media = media.includes(id) ? media.filter((m) => m !== id) : [...media, id];
	};
</script>

<fieldset class="media">
	<legend>Pictures and clips</legend>
	<p class="quiet">
		The first one is the cover. Only items cleared in the media library can be posted.
	</p>
	{#each media as id (id)}
		{@const c = choiceOf(id)}
		<Hidden fields={{ media: id }} />
		<div class="item">
			{#if c.thumb}
				<img src={c.thumb} alt="" width="56" height="56" loading="lazy" />
			{:else}
				<span class="ph" aria-hidden="true">
					<Icon name={c.video ? 'video' : 'image'} size={22} />
				</span>
			{/if}
			<span class="label">{c.label}</span>
			<Badge tone={c.ready ? 'ok' : 'neutral'}>
				{c.ready ? 'Cleared' : 'Not cleared yet'}
			</Badge>
			<Button type="button" size="sm" variant="quiet" onclick={() => toggle(id)}>
				Take off<span class="visually-hidden">: {c.label}</span>
			</Button>
		</div>
	{:else}
		<p class="quiet">None yet.</p>
	{/each}
	<Button type="button" variant="secondary" icon="plus" onclick={() => (picking = true)}>
		Add pictures or clips
	</Button>
</fieldset>

<Sheet bind:open={picking} title="Add pictures or clips">
	<p class="quiet">
		Newest first. Pictures not yet cleared show as a plain panel: you can plan with them, and the
		post can be marked ready once a leader clears them.
	</p>
	{#if choices.length}
		<ul class="grid">
			{#each choices as c (c.id)}
				{@const on = media.includes(c.id)}
				<li>
					<button
						type="button"
						class="pick"
						class:on
						aria-pressed={on}
						onclick={() => toggle(c.id)}
					>
						{#if c.thumb}
							<img src={c.thumb} alt="" loading="lazy" />
						{:else}
							<span class="ph big" aria-hidden="true">
								<Icon name={c.video ? 'video' : 'image'} size={26} />
							</span>
						{/if}
						<span class="label">{c.label}</span>
						<span class="tag">{on ? 'On this post' : c.ready ? 'Cleared' : 'Not cleared yet'}</span>
					</button>
				</li>
			{/each}
		</ul>
	{:else}
		<p>The media library is empty for now.</p>
	{/if}
	<Button type="button" full onclick={() => (picking = false)}>Done</Button>
</Sheet>

<style>
	.media {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	.media legend {
		padding: 0;
		font-weight: var(--w-semi);
	}
	.item {
		display: grid;
		grid-template-columns: 56px 1fr auto;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-width: 0;
	}
	.item > :global(:last-child) {
		grid-column: 2 / -1;
		justify-self: start;
	}
	.item img,
	.ph {
		width: 56px;
		height: 56px;
		border-radius: var(--r-sm);
		object-fit: cover;
		grid-row: span 2;
	}
	.ph {
		display: grid;
		place-items: center;
		background: var(--sf2);
		color: var(--ink2);
	}
	.label {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
		gap: var(--s-2);
		margin: var(--s-3) 0;
		padding: 0;
		list-style: none;
	}
	.pick {
		display: grid;
		gap: var(--s-1);
		width: 100%;
		min-height: 44px;
		padding: var(--s-1);
		border: 2px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--card);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: border-color var(--dur-2) var(--ease-out);
	}
	.pick.on {
		border-color: var(--acc);
	}
	.pick:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.pick img,
	.ph.big {
		width: 100%;
		height: auto;
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: var(--r-sm);
		grid-row: auto;
	}
	.pick .label {
		font-size: var(--t-sm);
	}
	.tag {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
</style>
