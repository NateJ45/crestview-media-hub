<script lang="ts" module>
	export interface MemberGroup {
		key: string;
		label: string;
		people: { name: string; presence?: 'here' | 'away' | null }[];
	}
</script>

<script lang="ts">
	// The room's people column: first names already seen in this room (writers and people who
	// reacted), grouped under headings with a count. Today there is one group, "In this room";
	// `groups` takes more (leaders, each team) once the room's member list is served, and each
	// row has a `presence` slot for a later step. No contact details, never a full name.
	import ChatAvatar from './ChatAvatar.svelte';

	let {
		groups,
		onperson
	}: {
		groups: MemberGroup[];
		onperson?: (name: string, anchor: HTMLElement) => void;
	} = $props();
</script>

<div class="members">
	{#each groups as g (g.key)}
		<section aria-labelledby="mg-{g.key}">
			<h2 id="mg-{g.key}">{g.label}: {g.people.length}</h2>
			<ul>
				{#each g.people as p (p.name)}
					<li>
						<button
							type="button"
							class="person"
							onclick={(e) => onperson?.(p.name, e.currentTarget)}
						>
							<ChatAvatar name={p.name} size="sm" presence={p.presence ?? null} />
							<span class="nm">{p.name}</span>
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<p class="none">People show here once they write in this room.</p>
	{/each}
</div>

<style>
	.members {
		display: grid;
		align-content: start;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-2);
	}
	h2 {
		margin: 0 0 var(--s-1);
		padding-inline: var(--s-2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	ul {
		display: grid;
		gap: var(--s-h);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.person {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--side-row);
		padding: var(--s-1) var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		text-align: start;
		cursor: pointer;
		transition: background var(--dur-1) var(--ease-out);
	}
	.person:hover {
		background: var(--sf2);
	}
	.person:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -2px; /* raw-ok: the ring sits inside the row */
	}
	.nm {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.none {
		margin: 0;
		padding: 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (pointer: coarse) {
		.person {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.person {
			transition: none;
		}
	}
</style>
