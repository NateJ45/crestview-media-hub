<script lang="ts">
	// Picks one picture for a photo field or the share picture: the current one as a
	// thumbnail with its description, and "Choose a picture" opening a sheet of the pictures
	// a public page may show (ready library pictures, with the hub's own approved photos the
	// page already uses), plus "No picture". Stores `media:<id>`, or null for the drawn panel.
	import { Button, Sheet } from '#lib/components/ui/index.js';
	import type { PhotoChoice } from './+page.server.js';

	let {
		label,
		id,
		photos,
		value,
		error = null,
		none = 'No picture: a drawn panel in the job colour shows instead.',
		onpick
	}: {
		label: string;
		id: string;
		photos: PhotoChoice[];
		value: string | null;
		error?: string | null;
		none?: string;
		onpick: (ref: string | null) => void;
	} = $props();

	let open = $state(false);
	const current = $derived(value ? photos.find((p) => p.ref === value) : undefined);

	function pick(ref: string | null) {
		onpick(ref);
		open = false;
	}
</script>

<div class="pp" role="group" aria-labelledby="{id}-l">
	<p class="pp-l" id="{id}-l">{label}</p>
	<div class="pp-now">
		{#if current}
			<img src={current.src} alt="" width="96" height="64" loading="lazy" />
			<p>{current.alt}</p>
		{:else if value}
			<p>A picture that is not in the library any more. Choose another one.</p>
		{:else}
			<p class="adm-muted">{none}</p>
		{/if}
	</div>
	<Button type="button" variant="secondary" onclick={() => (open = true)}>Choose a picture</Button>
	{#if error}<p class="err" id="{id}-err">{error}</p>{/if}
</div>

<Sheet bind:open title="Choose a picture for “{label}”">
	{#if !photos.length}
		<p class="adm-muted">
			No pictures are ready for public pages yet. A picture is ready once its release is ticked in
			Pictures, with who approved it.
		</p>
	{/if}
	<ul class="choices">
		<li>
			<button type="button" class="choice" aria-pressed={value === null} onclick={() => pick(null)}>
				<span class="blank" aria-hidden="true"></span>
				<span>No picture</span>
			</button>
		</li>
		{#each photos as p (p.ref)}
			<li>
				<button
					type="button"
					class="choice"
					aria-pressed={value === p.ref}
					onclick={() => pick(p.ref)}
				>
					<img src={p.src} alt="" width="120" height="80" loading="lazy" />
					<span>{p.alt}</span>
				</button>
			</li>
		{/each}
	</ul>
</Sheet>

<style>
	.pp {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.pp-l {
		margin: 0;
		font-weight: 700;
	}
	.pp-now {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.pp-now p {
		margin: 0;
	}
	img {
		flex-shrink: 0;
		object-fit: cover;
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.err {
		margin: 0;
		color: var(--badink);
		font-weight: 600;
	}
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
		border-radius: var(--r-md);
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
		font-weight: 700;
	}
	.choice:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.blank {
		width: 120px;
		height: 80px;
		flex-shrink: 0;
		border-radius: var(--r-sm);
		background: repeating-linear-gradient(135deg, var(--sf2) 0 10px, var(--ln) 10px 12px);
	}
	@media (prefers-reduced-motion: reduce) {
		.choice {
			transition: none;
		}
	}
</style>
