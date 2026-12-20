<script lang="ts">
	// "New message" from the rail's Direct messages +: pick one person, or up to nine for a group
	// (ten with you). The list comes from GET /my/chat/dm/people: adults only, never you, first name
	// and last initial. The server checks every pick again (`openDm`), and a 1:1 that already
	// exists is reopened, never made twice.
	import { MAX_DM_PEOPLE } from '#lib/chat.js';
	import { startDm } from '#lib/chat-dm.js';
	import Button from '../ui/Button.svelte';
	import Field from '../ui/Field.svelte';
	import LoadProblem from '../ui/LoadProblem.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Skeleton from '../ui/Skeleton.svelte';
	import { readPart } from '#lib/time-limit.js';
	import ChatAvatar from './ChatAvatar.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	interface Candidate {
		pid: string;
		name: string;
		chip: string;
	}

	const uid = $props.id();
	let people = $state<Candidate[] | null>(null);
	let find = $state('');
	let picked = $state<string[]>([]);
	let problem = $state<string | null>(null);
	let busy = $state(false);
	let failed = $state(false);
	const most = MAX_DM_PEOPLE - 1;

	$effect(() => {
		if (!open) return;
		find = '';
		picked = [];
		problem = null;
		void load();
	});

	async function load() {
		failed = false;
		try {
			people = (await readPart<{ people: Candidate[] }>('/my/chat/dm/people')).people;
		} catch {
			failed = true;
		}
	}

	const shown = $derived.by(() => {
		const q = find.trim().toLowerCase();
		return (people ?? []).filter((p) => !q || p.name.toLowerCase().includes(q));
	});

	function toggle(pid: string, on: boolean) {
		if (on && !picked.includes(pid) && picked.length < most) picked = [...picked, pid];
		else if (!on) picked = picked.filter((p) => p !== pid);
	}

	async function go(e: SubmitEvent) {
		e.preventDefault();
		if (busy || !picked.length) return;
		busy = true;
		problem = await startDm(picked);
		busy = false;
		if (!problem) open = false;
	}
</script>

<Sheet
	bind:open
	title="New message"
	subtitle="Private between you. Leaders cannot read it unless a message is reported."
	width="narrow"
>
	<form id="{uid}-f" class="form" onsubmit={go}>
		<Field id="{uid}-q" type="search" label="Find someone" bind:value={find} autocomplete="off" />
		<p class="note" aria-live="polite">
			{picked.length
				? `${picked.length} picked${picked.length >= most ? ` (${most} at most)` : ''}`
				: `Pick one person, or up to ${most} for a group.`}
		</p>
		{#if failed && !people}
			<LoadProblem words="The list did not load." retry={load} />
		{:else if people === null}
			<Skeleton variant="rows" lines={5} delay={0} label="Loading the list" />
		{:else if !shown.length}
			<p class="note">{find.trim() ? 'Nobody by that name.' : 'Nobody to message yet.'}</p>
		{:else}
			<ul class="list" aria-label="People">
				{#each shown as p (p.pid)}
					{@const on = picked.includes(p.pid)}
					<li>
						<label class="row" class:on>
							<input
								type="checkbox"
								checked={on}
								disabled={!on && picked.length >= most}
								onchange={(e) => toggle(p.pid, e.currentTarget.checked)}
							/>
							<ChatAvatar name={p.name} pid={p.pid} size="sm" />
							<span class="nm">{p.name}</span>
							{#if p.chip}<span class="chip">{p.chip}</span>{/if}
						</label>
					</li>
				{/each}
			</ul>
		{/if}
		{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
	</form>
	{#snippet footer()}
		<Button variant="secondary" onclick={() => (open = false)}>Cancel</Button>
		<Button type="submit" form="{uid}-f" disabled={busy || !picked.length}>
			{picked.length > 1 ? 'Start group' : 'Message'}
		</Button>
	{/snippet}
</Sheet>

<style>
	.form {
		display: grid;
		gap: var(--s-3);
	}
	.note,
	.problem {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.problem {
		color: var(--ink);
	}
	.list {
		display: grid;
		gap: var(--s-h);
		margin: 0;
		padding: 0;
		list-style: none;
		max-height: 50vh; /* raw-ok: the picker scrolls inside the sheet */
		overflow-y: auto;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--s-10);
		padding: var(--s-1) var(--s-2);
		border-radius: var(--r-sm);
		cursor: pointer;
		transition: background var(--dur-1) var(--ease-out);
	}
	.row:hover,
	.row.on {
		background: var(--sf2);
	}
	@media (pointer: coarse) {
		.row {
			min-height: var(--tap);
		}
	}
	.row input {
		width: var(--s-5);
		height: var(--s-5);
		margin: 0;
		accent-color: var(--acc);
	}
	.nm {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-size: var(--t-base);
		font-weight: var(--w-medium);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chip {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
</style>
