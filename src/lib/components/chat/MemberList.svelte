<script lang="ts" module>
	import type { Presence } from '#lib/chat.js';
	export interface MemberGroup {
		key: string;
		label: string;
		/** `pid` is the opaque id (face, card, presence); `chip` sits beside the name. */
		people: { name: string; pid?: string; chip?: string; presence?: Presence | null }[];
	}
</script>

<script lang="ts">
	// The room's people column: the people who can read the room (served by /my/chat/people from
	// the team directory), grouped Leaders first, then each team, each heading with a count. Each
	// row is the person's face, first name and last initial, a chip, and presence (online, idle or
	// offline, always in words too). No contact details, never a full name.
	import ChatAvatar from './ChatAvatar.svelte';

	let {
		groups,
		onperson
	}: {
		groups: MemberGroup[];
		onperson?: (name: string, anchor: HTMLElement, pid?: string) => void;
	} = $props();
</script>

<div class="members">
	{#each groups as g (g.key)}
		<section aria-labelledby="mg-{g.key}">
			<h2 id="mg-{g.key}">{g.label}: {g.people.length}</h2>
			<ul>
				{#each g.people as p (p.pid || p.name)}
					<li>
						<button
							type="button"
							class="person"
							class:off={p.presence === 'offline'}
							onclick={(e) => onperson?.(p.name, e.currentTarget, p.pid)}
						>
							<ChatAvatar name={p.name} pid={p.pid} size="sm" presence={p.presence ?? null} />
							<span class="nm">{p.name}</span>
							{#if p.chip && p.chip !== g.label}<span class="chip">{p.chip}</span>{/if}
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
		font-size: var(--t-sm);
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
		min-height: var(--s-10);
		padding: var(--s-1) var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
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
	/* Offline people read a step quieter (the dot and its words say so too). */
	.person.off .nm {
		color: var(--ink2);
	}
	.chip {
		flex: none;
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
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
