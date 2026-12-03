<script lang="ts">
	// A dismissible setup card for a feature being switched on: up to three numbered steps (one
	// line of what to do and one action each), a meter, and "Not now". It switches nothing on:
	// the actions go to the screen where the step is done. "Not now" is remembered per person in
	// D1 (first_run, the way the Get set up card does it), never in the browser. Folded to its
	// header row on a phone until asked (the same fold as the Get set up card).
	import Icon from '../Icon.svelte';
	import Button from './Button.svelte';
	import Card from './Card.svelte';
	import SegMeter from './SegMeter.svelte';
	import { postAction } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';

	interface Step {
		title: string;
		how: string;
		label: string;
		href: string;
		done: boolean;
	}

	let {
		id,
		title,
		lede,
		steps,
		dismissAction,
		class: extra = ''
	}: {
		/** Stored with the dismissal; also names the folded body. */
		id: string;
		title: string;
		lede?: string;
		steps: Step[];
		/** The form action that remembers "Not now" (it gets `step=<id>`). */
		dismissAction: string;
		class?: string;
	} = $props();

	const count = $derived(steps.filter((s) => s.done).length);
	let away = $state(false);
	// svelte-ignore state_referenced_locally
	let open = $state(
		typeof matchMedia === 'undefined' || !matchMedia('(max-width: 719.98px)').matches
	);

	async function notNow() {
		away = true;
		try {
			await postAction(dismissAction, { step: id });
			toast.show({ message: 'Put away. Setup brings it back after a reset.', tone: 'ok' });
		} catch (e) {
			away = false;
			toast.show({ message: (e as Error).message, tone: 'error' });
		}
	}
</script>

{#if !away}
	<Card class={extra} {title} level={3} figure="{count} of {steps.length}" pad="flush">
		{#snippet action()}
			<span class="wide"><Button size="sm" variant="quiet" onclick={notNow}>Not now</Button></span>
			<span class="narrow">
				<Button
					size="sm"
					variant="quiet"
					aria-expanded={open}
					aria-controls="ss-{id}"
					onclick={() => (open = !open)}
				>
					{open ? 'Hide steps' : 'Show steps'}
				</Button>
			</span>
		{/snippet}
		<div class="body" class:open id="ss-{id}">
			{#if lede}<p class="lede">{lede}</p>{/if}
			<SegMeter value={count} max={steps.length} label="Steps the hub can see" unit="done" thin />
			<ol>
				{#each steps as s, i (s.title)}
					<li class:ok={s.done}>
						<span class="mark" aria-hidden="true">
							{#if s.done}<Icon name="check" size={16} stroke={3} />{:else}{i + 1}{/if}
						</span>
						<div class="text">
							<p class="t">
								{s.title}{#if s.done}<span class="visually-hidden">, done</span>{/if}
							</p>
							<p class="how">{s.how}</p>
							{#if !s.done}
								<p>
									<Button size="sm" variant="secondary" href={s.href}>{s.label}</Button>
								</p>
							{/if}
						</div>
					</li>
				{/each}
			</ol>
			<p class="narrow away"><Button size="sm" variant="quiet" onclick={notNow}>Not now</Button></p>
		</div>
	</Card>
{/if}

<style>
	.body {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		padding: var(--s-5);
	}
	.body:not(.open) {
		display: none;
	}
	.narrow {
		display: none;
	}
	@media (max-width: 719.98px) {
		.wide {
			display: none;
		}
		.narrow {
			display: contents;
		}
		.away {
			display: block;
		}
	}
	p {
		margin: 0;
	}
	.lede,
	.how {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	li {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
	}
	.mark {
		flex: none;
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		box-shadow: var(--ring-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.ok .mark {
		background: var(--ok);
		box-shadow: none;
		color: var(--sf);
	}
	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.t {
		font-weight: var(--w-semi);
		line-height: 28px; /* raw-ok: matches the 28px step marker */
	}
	.ok .t {
		color: var(--ink2);
		font-weight: var(--w-medium);
	}
</style>
