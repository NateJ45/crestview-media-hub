<script lang="ts">
	// The message bar's one suggestion list (docs/DESIGN.md "Chat", "Suggestions"): a card over the
	// field for `@` people and groups, `#` rooms, `:` emoji and `/` commands. The same keys for all
	// four (the Composer owns them: Up and Down, Tab and Enter accept, Esc closes); the pointer moving
	// over a row selects it and a press accepts it. A listbox, so a screen reader hears each row.
	import { TEAM_LABELS } from '#lib/teams.js';
	import { HUB_CATEGORIES } from '#lib/chat-hub.js';
	import { roomSem } from '#lib/chat-ui.js';
	import type { Row, TriggerKind } from '#lib/chat-suggest.js';
	import { rise } from '#lib/motion.js';
	import IconTile from '../ui/IconTile.svelte';
	import ChatAvatar from './ChatAvatar.svelte';
	import EmojiGlyph from './EmojiGlyph.svelte';
	import type { Presence } from '#lib/chat.js';

	let {
		rows,
		active,
		kind,
		id,
		onpick,
		onhover
	}: {
		rows: Row[];
		active: number;
		kind: TriggerKind;
		/** The list's id: the field names it as its listbox. */
		id: string;
		onpick: (i: number) => void;
		onhover: (i: number) => void;
	} = $props();

	const HEADINGS: Record<TriggerKind, string> = {
		'@': 'People in this room',
		'#': 'Rooms',
		':': 'Emoji',
		'/': 'Commands'
	};
	const where = (r: Extract<Row, { kind: 'room' }>['room']) => {
		const cat = HUB_CATEGORIES.find((c) => c.key === r.category)?.label;
		return cat ?? (r.team ? TEAM_LABELS[r.team] : r.kind === 'leaders' ? 'Leaders' : 'Everyone');
	};
	const word = (p: string | null | undefined) =>
		p === 'online' ? 'Online' : p === 'idle' ? 'Away' : '';
</script>

<div class="suggest" in:rise={{ y: 4 }}>
	<p class="suggest-h" aria-hidden="true">{HEADINGS[kind]}</p>
	<ul {id} role="listbox" aria-label={HEADINGS[kind]}>
		{#each rows as r, i (r.key)}
			<li
				id="{id}-o{i}"
				role="option"
				aria-selected={i === active}
				class:on={i === active}
				onpointermove={() => i !== active && onhover(i)}
				onpointerdown={(e) => {
					e.preventDefault();
					onpick(i);
				}}
			>
				{#if r.kind === 'person'}
					<ChatAvatar
						name={r.person.name}
						pid={r.person.pid}
						size="sm"
						presence={(r.person.presence as Presence | null | undefined) ?? null}
					/>
					<span class="nm">{r.person.name}</span>
					{#if r.person.chip}<span class="chip">{r.person.chip}</span>{/if}
					{#if word(r.person.presence)}<span class="visually-hidden">
							{word(r.person.presence)}
						</span>{/if}
				{:else if r.kind === 'group'}
					<span class="ini group" aria-hidden="true">@</span>
					<span class="nm">@{r.label}</span>
					<span class="sub">{r.help}</span>
				{:else if r.kind === 'room'}
					<IconTile sem={roomSem(r.room)} size="sm" />
					<span class="nm">{r.room.label}</span>
					<span class="sub">{where(r.room)}</span>
				{:else if r.kind === 'emoji'}
					<span class="glyph" aria-hidden="true">
						{#if r.url}<img class="team" src={r.url} alt="" />{:else}<EmojiGlyph
								value={r.value}
							/>{/if}
					</span>
					<span class="nm">:{r.code}:</span>
				{:else}
					<span class="cmd">/{r.name}</span>
					{#if r.hint}<span class="hint">{r.hint}</span>{/if}
					<span class="sub">{r.help}</span>
				{/if}
				{#if i === active}<kbd class="kbd-only" aria-hidden="true">Enter</kbd>{/if}
			</li>
		{/each}
	</ul>
</div>

<style>
	/* A card over the field, anchored above it; a phone gets the whole width of the bar. */
	.suggest {
		position: absolute;
		inset-inline: 0;
		bottom: calc(100% + var(--s-3));
		z-index: var(--z-menu);
		max-width: 26rem;
		max-height: min(24rem, 50dvh);
		overflow-y: auto;
		padding: var(--s-1);
		border-radius: var(--r-sm);
		background: var(--card);
		box-shadow: var(--ring), var(--e-3);
	}
	.suggest-h {
		margin: 0;
		padding: var(--s-1) var(--s-2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--input-h);
		padding: 0 var(--s-2);
		border-radius: var(--r-xs);
		color: var(--ink);
		font-size: var(--t-base);
		cursor: pointer;
	}
	li.on {
		background: var(--accbg);
		color: var(--acc);
	}
	.nm {
		flex: none;
		max-width: 60%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: var(--w-medium);
	}
	.sub,
	.hint {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	li.on .sub,
	li.on .hint {
		color: inherit;
	}
	.hint {
		flex: none;
		max-width: 40%;
		font-family: var(--mono);
	}
	.cmd {
		flex: none;
		font-family: var(--mono);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.chip {
		flex: none;
		margin-inline-start: auto;
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	li.on .chip {
		background: var(--card);
	}
	.ini {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-weight: var(--w-bold);
	}
	.glyph {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--s-8);
		font-size: var(--t-lg);
	}
	.team {
		width: 1.375em;
		height: 1.375em;
		object-fit: contain;
	}
	kbd {
		flex: none;
		margin-inline-start: auto;
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: var(--card);
		box-shadow: var(--ring-firm);
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-xs);
	}
	@media (pointer: coarse) {
		li {
			min-height: var(--tap);
		}
		kbd {
			display: none;
		}
	}
</style>
