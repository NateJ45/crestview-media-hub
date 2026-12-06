<script lang="ts">
	// The small list editor for a gear item's "Learn this kit" links: a short name, what kind it
	// is and the https address. Up to 8, move up and down, remove. Nothing is saved here: the
	// whole list rides along as JSON with the item's one Save (the check is `cleanGearLinks`).
	import { Button, Field } from '#lib/components/ui/index.js';
	import { GEAR_LIMITS, GEAR_LINK_KINDS, GEAR_LINK_WORDS, type GearLink } from '#lib/gear.js';

	let { links = $bindable([]), error }: { links?: GearLink[]; error?: string } = $props();

	const kinds = GEAR_LINK_KINDS.map((k) => ({ value: k, label: GEAR_LINK_WORDS[k] }));

	function add() {
		if (links.length >= GEAR_LIMITS.links) return;
		links = [...links, { label: '', kind: 'manual', url: '' }];
	}
	function move(i: number, by: -1 | 1) {
		const j = i + by;
		if (j < 0 || j >= links.length) return;
		const next = [...links];
		[next[i], next[j]] = [next[j], next[i]];
		links = next;
	}
	const remove = (i: number) => (links = links.filter((_, n) => n !== i));
</script>

<fieldset class="links">
	<legend>Learn this kit</legend>
	<p class="hint">
		Manuals, quick starts and the maker's support page. https addresses only, and they open in a new
		tab. Up to {GEAR_LIMITS.links}.
	</p>
	{#if links.length}
		<ol>
			{#each links as l, i (i)}
				<li>
					<div class="row">
						<Field
							label="Name"
							id="gear-link-label-{i}"
							maxlength={GEAR_LIMITS.linkLabel}
							placeholder="For example: Operation manual"
							bind:value={l.label}
						/>
						<Field
							label="Kind"
							id="gear-link-kind-{i}"
							type="select"
							options={kinds}
							bind:value={l.kind}
						/>
					</div>
					<Field
						label="Address"
						id="gear-link-url-{i}"
						placeholder="https://"
						inputmode="url"
						maxlength={GEAR_LIMITS.linkUrl}
						bind:value={l.url}
					/>
					<div class="tools">
						<Button
							type="button"
							variant="secondary"
							icon="arrow-up"
							onclick={() => move(i, -1)}
							disabled={i === 0}
						>
							Move up<span class="visually-hidden"> (link {i + 1})</span>
						</Button>
						<Button
							type="button"
							variant="secondary"
							icon="arrow-down"
							onclick={() => move(i, 1)}
							disabled={i === links.length - 1}
						>
							Move down<span class="visually-hidden"> (link {i + 1})</span>
						</Button>
						<Button type="button" variant="quiet" onclick={() => remove(i)}>
							Remove<span class="visually-hidden"> link {i + 1}</span>
						</Button>
					</div>
				</li>
			{/each}
		</ol>
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	<div>
		<Button
			type="button"
			variant="secondary"
			icon="plus"
			onclick={add}
			disabled={links.length >= GEAR_LIMITS.links}
		>
			Add a link
		</Button>
	</div>
</fieldset>

<style>
	.links {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		font-weight: var(--w-semi);
	}
	.hint {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	ol {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
		gap: var(--s-3);
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.error {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
</style>
