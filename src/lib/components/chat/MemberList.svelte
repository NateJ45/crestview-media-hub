<script lang="ts" module>
	import type { Presence } from '#lib/chat.js';
	import type { GameCard, RoleChip } from '#lib/chat-roles.js';
	export interface MemberGroup {
		key: string;
		label: string;
		/** `pid` is the opaque id (face, card, presence); `chip` sits beside the name. */
		people: {
			name: string;
			pid?: string;
			chip?: string;
			chips?: RoleChip[];
			tone?: string | null;
			status?: string;
			badges?: GameCard['badges'];
			presence?: Presence | null;
		}[];
	}
</script>

<script lang="ts">
	// The room's people column: the people who can read the room (served by /my/chat/people from
	// the team directory), grouped Leaders, Online, then Offline, each heading with a count, each group
	// in name order and nothing else (never ranked). A find field narrows the list by first name. Each
	// row is the person's face, first name and last initial, a chip, and presence (online, idle or
	// offline, always in words too). No contact details, never a full name.
	import { badgeById } from '#lib/badges.js';
	import { hueOf } from '#lib/chat-roles.js';
	import BadgeEmblem from '../game/BadgeEmblem.svelte';
	import ChatAvatar from './ChatAvatar.svelte';
	import { contextMenu, type CtxSpec } from '../ui/context-menu.svelte.js';
	import { rove } from '#lib/chat-keys.js';
	import { groupMembers } from '#lib/chat-members.js';
	import Field from '../ui/Field.svelte';

	let {
		groups,
		onperson,
		personmenu
	}: {
		groups: MemberGroup[];
		onperson?: (name: string, anchor: HTMLElement, pid?: string) => void;
		/** Right-click on a person: what can be done with them (DESIGN.md "Context menus"). */
		personmenu?: (name: string, pid: string | undefined, el: HTMLElement) => CtxSpec | null;
	} = $props();

	const uid = $props.id();
	let find = $state('');

	const sections = $derived(groupMembers(groups, find));
</script>

<div class="members" data-chat-region="members" use:rove={{ items: 'button.person' }}>
	{#if groups.some((g) => g.people.length > 1)}
		<div class="find">
			<Field
				id="{uid}-find"
				label="Find a member"
				type="search"
				hideLabel
				bind:value={find}
				placeholder="Find a member"
			/>
		</div>
	{/if}
	{#each sections as g (g.key)}
		<section aria-labelledby="mg-{g.key}">
			<h2 id="mg-{g.key}">{g.label}, {g.people.length}</h2>
			<ul>
				{#each g.people as p (p.pid || p.name)}
					<li>
						<button
							type="button"
							class="person"
							class:off={p.presence === 'offline'}
							onclick={(e) => onperson?.(p.name, e.currentTarget, p.pid)}
							use:contextMenu={(el) => personmenu?.(p.name, p.pid, el)}
						>
							<ChatAvatar name={p.name} pid={p.pid} size="sm" presence={p.presence ?? null} />
							<span class="who">
								<span class="line">
									<span class="nm" style:color={p.tone ? `var(--${p.tone})` : undefined}>
										{p.name}
									</span>
									{#if p.chips?.[0] && p.chips[0].label !== g.label}
										<span
											class="chip"
											class:filled={p.chips[0].filled}
											data-hue={hueOf(p.chips[0].tone)}
										>
											{p.chips[0].label}
										</span>
									{:else if p.chip && p.chip !== g.label}
										<span class="chip">{p.chip}</span>
									{/if}
								</span>
								{#if p.status}<span class="sub">{p.status}</span>{/if}
								{#if p.badges?.length}
									<span
										class="embs"
										role="img"
										aria-label="Badges: {p.badges.map((b) => b.name).join(', ')}"
									>
										{#each p.badges as b (b.id)}
											{@const def = badgeById(b.id)}
											{#if def}<BadgeEmblem badge={def} size={20} />{/if}
										{/each}
									</span>
								{/if}
							</span>
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<p class="none" role="status">
			{find.trim()
				? 'No one here has that first name.'
				: 'People show here once they write in this room.'}
		</p>
	{/each}
</div>

<style>
	.members {
		display: grid;
		align-content: start;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-2);
	}
	.find {
		padding-inline: var(--s-2);
	}
	h2 {
		margin: 0 0 var(--s-1);
		padding-inline: var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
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
	.chip[data-hue] {
		border: 1px solid var(--hue); /* raw-ok: a hairline outline, the word carries the meaning too */
		background: transparent;
		color: var(--hue);
	}
	.chip.filled {
		background: var(--huebg);
	}
	.who {
		display: grid;
		flex: 1;
		min-width: 0;
		gap: var(--s-h);
	}
	.line {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.sub {
		overflow: hidden;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.embs {
		display: flex;
		gap: var(--s-h);
	}
	.nm {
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
