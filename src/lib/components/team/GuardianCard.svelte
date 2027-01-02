<script lang="ts">
	// "Add my child" on My details (docs/GUARDIANS-PLAN.md, docs/DESIGN.md "Looking at a child's
	// hub"): a team member asks for their child to be linked, a leader says yes from Needs you. It
	// stores an ask and nothing else (no Roster row, no email, nothing to the Sheet). Linked children
	// are listed with a way to end the link. Never drawn for a child, or while looking at one.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Card, Field, ListRow, Sheet } from '../ui/index.js';
	import ChildDevices from './ChildDevices.svelte';

	let {
		children,
		asks
	}: {
		/** Live links: the Roster name of the child and the link to end. */
		children: {
			id: number;
			name: string;
			devices: { id: string; name: string; lastSeen: string; shared: boolean }[];
		}[];
		/** Asks no leader has answered yet. */
		asks: { id: number; name: string }[];
	} = $props();

	let first = $state('');
	let last = $state('');
	let jobs = $state('');
	let busy = $state(false);
	let adding = $state(false);
</script>

<Card sem="people" title="Your children on a team" pad="flush">
	{#if children.length}
		<ul class="list">
			{#each children as c (c.id)}
				<li>
					<span class="n">{c.name}</span>
					<form method="POST" action="?/endChild" use:busyEnhance={{ toast: true, reset: false }}>
						<input type="hidden" name="id" value={c.id} />
						<Button type="submit" size="sm" variant="secondary">End the link</Button>
					</form>
					<ChildDevices
						name={c.name.trim().split(/\s+/)[0] || c.name}
						linkId={c.id}
						devices={c.devices}
						action="?/signOutChild"
					/>
				</li>
			{/each}
		</ul>
	{/if}
	{#if asks.length}
		<ul class="list">
			{#each asks as a (a.id)}
				<li>
					<span class="n">{a.name}</span>
					<span class="wait">With the leaders</span>
				</li>
			{/each}
		</ul>
	{/if}
	<ul class="ui-list">
		<ListRow
			title="Add my child"
			meta="For a child with no email of their own"
			metaLines="all"
			onclick={() => (adding = true)}
		/>
	</ul>
</Card>

<Sheet
	bind:open={adding}
	title="Add my child"
	subtitle="You get their emails and can look at their hub to confirm, swap or say they can't make it. Chat, exams and leader pages stay with them."
>
	<form
		method="POST"
		action="?/addChild"
		class="add"
		use:busyEnhance={{
			busy: (b) => (busy = b),
			toast: true,
			after: (r) => {
				if (r.type === 'success') adding = false;
			}
		}}
	>
		<div class="two">
			<Field label="First name" id="gc-first" name="first" bind:value={first} maxlength={30} />
			<Field label="Last name" id="gc-last" name="last" bind:value={last} maxlength={30} />
		</div>
		<Field
			label="Jobs they are interested in"
			id="gc-jobs"
			name="jobs"
			bind:value={jobs}
			maxlength={120}
			optional
		/>
		<Button type="submit" variant="secondary" {busy}>Ask a leader to link them</Button>
	</form>
</Sheet>

<style>
	.list {
		list-style: none;
		margin: 0;
		padding: var(--s-3) var(--s-4) 0;
		display: grid;
		gap: var(--s-2);
	}
	.list li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: 44px;
	}
	.list li :global(.dev) {
		flex: 1 0 100%;
	}
	.n {
		font-weight: var(--w-semi);
	}
	.wait {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.add {
		display: grid;
		gap: var(--s-3);
	}
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		gap: var(--s-3);
	}
</style>
