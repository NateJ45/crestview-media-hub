<script lang="ts">
	// Share an event or a shoot as a card (build A2, DESIGN.md "Event cards"): the upcoming events and
	// shoots this person can open, from the hub (`cardChoices`, the boards' own rules). Picking one
	// sends it with whatever is typed in the bar. Taking a place still happens through the board's
	// own path when someone says Yes on the card.
	import Icon from '../Icon.svelte';
	import LoadProblem from '../ui/LoadProblem.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Skeleton from '../ui/Skeleton.svelte';
	import { readPart } from '#lib/time-limit.js';

	type Pick = { kind: 'event' | 'shoot'; id: string; title: string; when: string };

	let {
		open = $bindable(false),
		room,
		onpick
	}: {
		open?: boolean;
		room: string;
		onpick: (p: Pick) => Promise<string | null>;
	} = $props();

	let list = $state<Pick[] | null>(null);
	let busy = $state<string | null>(null);
	let problem = $state('');
	let failed = $state(false);

	$effect(() => {
		if (!open || !room) return;
		load(room);
	});
	function load(id: string) {
		problem = '';
		list = null;
		failed = false;
		readPart<{ cards?: Pick[] }>(`/my/chat/api?room=${encodeURIComponent(id)}&cards=1`)
			.then((d) => (list = d.cards ?? []))
			.catch(() => (failed = true));
	}

	async function pick(p: Pick) {
		busy = p.id;
		const r = await onpick(p);
		busy = null;
		if (r) problem = r;
		else open = false;
	}
</script>

<Sheet bind:open title="Share an event" closeLabel="Close">
	{#if failed && room}
		<LoadProblem words="What is coming up did not load." retry={() => load(room!)} />
	{:else if list === null}
		<Skeleton variant="rows" lines={4} delay={0} label="Getting what is coming up" />
	{:else if !list.length}
		<p class="quiet">Nothing coming up that you can share yet.</p>
	{:else}
		<ul class="list">
			{#each list as p (p.kind + p.id)}
				<li>
					<button
						type="button"
						class="row"
						disabled={!!busy}
						aria-busy={busy === p.id}
						onclick={() => pick(p)}
					>
						<span class="ic" aria-hidden="true">
							<Icon name={p.kind === 'shoot' ? 'camera' : 'calendar'} size={20} />
						</span>
						<span class="words">
							<span class="title">{p.title}</span>
							<span class="meta">{p.kind === 'shoot' ? 'Shoot' : 'Event'} · {p.when}</span>
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
</Sheet>

<style>
	.list {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--tap);
		padding: var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: start;
		cursor: pointer;
		transition: background var(--dur-1) var(--ease-out);
	}
	.row:hover:not(:disabled) {
		background: var(--sf2);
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
		min-width: 0;
	}
	.title {
		font-weight: var(--w-semi);
	}
	.meta,
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.quiet,
	.problem {
		margin: 0;
	}
	.problem {
		margin-top: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the row */
	}
	@media (prefers-reduced-motion: reduce) {
		.row {
			transition: none;
		}
	}
</style>
