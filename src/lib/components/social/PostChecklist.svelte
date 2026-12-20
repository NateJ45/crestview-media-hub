<script lang="ts">
	// The format's checklist: one tick form per step, submitted as you tick, with a thin bar for
	// how far it has got. From 1024px it sits open in the aside; on a phone (where the aside
	// comes before the form) it starts folded to its header, "Checklist 3 of 8", so the form is
	// one scroll away, and opens with a press (`transition:expand`). A tick moves the count and
	// the bar at once (DESIGN.md "Saves that show at once") and goes back with an error toast if
	// the hub refuses it.
	import { onMount } from 'svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import Icon from '../Icon.svelte';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import { Card, Hidden } from '#lib/components/ui/index.js';
	import { expand } from '#lib/motion.js';

	let {
		steps,
		ticks,
		edit = null
	}: {
		steps: { id: string; text: string; hint?: string | null }[];
		ticks: string[];
		/** Where to change this checklist, for whoever may (else null). */
		edit?: string | null;
	} = $props();

	const now = new Overlay<boolean>();
	const ticked = (id: string) => now.shown(id, ticks.includes(id));
	const isOn = (f: FormData) => f.get('on') === 'on';
	const tickCount = $derived(steps.filter((s) => ticked(s.id)).length);
	const pct = $derived(Math.round((tickCount / Math.max(1, steps.length)) * 100));
	let open = $state(true);
	onMount(() => {
		open = window.matchMedia('(min-width: 1024px)').matches;
	});
</script>

<Card title="Checklist" titleId="sp-check" level={2} figure="{tickCount} of {steps.length}">
	{#snippet action()}
		<button
			type="button"
			class="fold"
			aria-expanded={open}
			aria-controls="sp-check-list"
			onclick={() => (open = !open)}
		>
			{open ? 'Hide' : 'Show'}<span class="visually-hidden"> the checklist</span>
			<span class="chev" class:up={open}><Icon name="chevron" size={16} /></span>
		</button>
	{/snippet}
	<span class="bar" class:done={pct === 100} style:--pct="{pct}%" aria-hidden="true"></span>
	{#if open}
		<ul class="steps" id="sp-check-list" aria-labelledby="sp-check" transition:expand>
			{#each steps as s (s.id)}
				<li>
					<form
						method="POST"
						action="?/tick"
						use:busyEnhance={now.enhance(s.id, isOn, { reset: false, offline: true })}
					>
						<Hidden fields={{ step: s.id }} />
						<label class="step">
							<input
								type="checkbox"
								name="on"
								checked={ticked(s.id)}
								onchange={(e) => e.currentTarget.form?.requestSubmit()}
							/>
							<span>
								{s.text}
								{#if s.hint}<span class="hint">{s.hint}</span>{/if}
							</span>
						</label>
					</form>
				</li>
			{/each}
		</ul>
		{#if edit}<EditThis href={edit} label="Edit the checklist" />{/if}
	{/if}
</Card>

<style>
	.fold {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--btn-h);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.fold:hover {
		background: var(--sf2);
	}
	.fold:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
	}
	.chev {
		display: inline-flex;
		transform: rotate(90deg);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.chev.up {
		transform: rotate(-90deg);
	}
	.bar {
		display: block;
		height: var(--s-1);
		border-radius: var(--r-pill);
		background:
			linear-gradient(var(--acc), var(--acc)) 0 0 / var(--pct) 100% no-repeat,
			var(--sf2);
		transition: background-size var(--dur-3) var(--ease-out);
	}
	.bar.done {
		background: var(--ok);
	}
	.steps {
		display: grid;
		gap: var(--s-1);
		margin: var(--s-2) 0 0;
		padding: 0;
		list-style: none;
	}
	.steps form {
		margin: 0;
	}
	.step {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		min-height: 44px;
		padding: var(--s-2h) 0;
		cursor: pointer;
	}
	.step input {
		width: 20px;
		height: 20px;
		margin-top: var(--s-h);
		flex: none;
		accent-color: var(--acc);
	}
	.hint {
		display: block;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (prefers-reduced-motion: reduce) {
		.chev {
			transition: none;
		}
	}
</style>
