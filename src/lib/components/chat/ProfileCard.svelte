<script lang="ts">
	// A person's card from a name in chat, drawn from their team directory profile (chat-people.ts
	// reuses the directory's own loader, so nothing here decides privacy): a strip in their colour,
	// their face, first name and last initial, presence in words, chips for role and teams, and the
	// words the directory shows this viewer (what they do, bio, a fact, jobs), plus contact details
	// only where they share them and the directory would show them. Never away dates, never anything
	// that tells age. A viewer without `team.directory` gets the plain card: name, chip, no link.
	// "View profile" opens their directory page; "Message" (DMs, adults only, chatDirect on) only
	// when the caller passes `onmessage`; "Mention" puts @name in the field.
	import { page } from '$app/state';
	import { PRESENCE_WORDS, type ChatCard, type Presence } from '#lib/chat.js';
	import { toneOf } from '#lib/chat-ui.js';
	import { badgeById } from '#lib/badges.js';
	import { hueOf, type GameCard, type RoleChip } from '#lib/chat-roles.js';
	import { mutePerson } from '#lib/chat-me.js';
	import BadgeEmblem from '../game/BadgeEmblem.svelte';
	import LevelMark from '../game/LevelMark.svelte';
	import { telHref } from '#lib/profiles.js';
	import type { Face } from '#lib/profiles.js';
	import Button from '../ui/Button.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import ChatAvatar from './ChatAvatar.svelte';

	let {
		open = $bindable(false),
		name,
		pid = '',
		me = false,
		place = '',
		presence = null,
		onmention,
		onmessage
	}: {
		open?: boolean;
		/** The first name as the room shows it (used when the directory has nothing for them). */
		name: string;
		pid?: string;
		/** The card is the reader's own. */
		me?: boolean;
		/** Where they were seen ("In AV"). */
		place?: string;
		presence?: Presence | null;
		onmention?: (name: string) => void;
		onmessage?: (pid: string) => void;
	} = $props();

	type Person = {
		name: string;
		first: string;
		chip: string;
		chips?: RoleChip[];
		tone?: string | null;
		status?: string;
		face: Face | null;
		card: ChatCard | null;
	};
	const person = $derived(
		pid ? ((page.data as { chatPeople?: Record<string, Person> }).chatPeople?.[pid] ?? null) : null
	);
	const card = $derived(person?.card ?? null);
	const shown = $derived(person?.name ?? name);
	const chips = $derived<RoleChip[]>(
		person?.chips?.length
			? person.chips
			: person?.chip
				? [{ kind: 'team', label: person.chip, tone: 'acc', filled: false }]
				: []
	);

	// Level, XP and every earned badge (Nathan, 2026-12-05: everyone sees them on a chat profile).
	// Fetched when the card opens: derived by the Academy's own functions, never ranked.
	let game = $state<GameCard | null>(null);
	let loadedFor = '';
	$effect(() => {
		if (!open || !pid || loadedFor === pid) return;
		loadedFor = pid;
		game = null;
		void (async () => {
			try {
				const res = await fetch(`/my/chat/people?cards=${encodeURIComponent(pid)}&full=1`, {
					headers: { accept: 'application/json' }
				});
				if (res.ok)
					game = ((await res.json()) as { cards: Record<string, GameCard> }).cards[pid] ?? null;
			} catch {
				game = null;
			}
		})();
	});

	// Muting a person is for you only: their words fold shut and never notify you.
	let muted = $state<string[]>([]);
	$effect.pre(() => {
		muted = [...((page.data as { mutedPids?: string[] }).mutedPids ?? [])];
	});
	const isMuted = $derived(!!pid && muted.includes(pid));
	async function toggleMute() {
		if (!pid) return;
		const on = !isMuted;
		if (await mutePerson(pid, on)) muted = on ? [...muted, pid] : muted.filter((p) => p !== pid);
	}
</script>

<Sheet bind:open title="Profile" width="narrow" closeLabel="Close">
	<div class="card" data-hue={toneOf(name)}>
		<div class="banner" aria-hidden="true"></div>
		<div class="face"><ChatAvatar {name} {pid} size="lg" {presence} /></div>
		<p class="nm" style:color={person?.tone ? `var(--${person.tone})` : undefined}>
			{shown}{#if me}<span class="you">You</span>{/if}
		</p>
		{#if presence}<p class="state">{PRESENCE_WORDS[presence]}</p>{/if}
		{#if person?.status}<p class="status">{person.status}</p>{/if}
		{#if chips.length}
			<ul class="chips" aria-label="Role, teams and jobs">
				{#each chips as c (c.kind + c.label)}
					<li class:filled={c.filled} data-hue={hueOf(c.tone)}>{c.label}</li>
				{/each}
			</ul>
		{/if}
		{#if game}
			<div class="game" aria-label="Academy">
				<LevelMark level={game.level} size={40} />
				<p class="lv"><strong>Level {game.level}, {game.title}</strong><span>{game.xp} XP</span></p>
			</div>
			{#if game.badges.length}
				<ul class="badges" aria-label="Badges earned">
					{#each game.badges as b (b.id)}
						{@const def = badgeById(b.id)}
						<li>
							{#if def}<BadgeEmblem badge={def} size={36} />{/if}
							<span>{b.name}</span>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
		{#if place}<p class="where">{place}</p>{/if}
		{#if card}
			{#if card.does}<p class="line"><span class="lb">What I do</span>{card.does}</p>{/if}
			{#if card.bio}<p class="bio">{card.bio}</p>{/if}
			{#if card.fact}<p class="line"><span class="lb">A fact</span>{card.fact}</p>{/if}
			{#if card.jobs.length}
				<p class="line"><span class="lb">Jobs</span>{card.jobs.join(', ')}</p>
			{/if}
			{#if card.email || card.phone}
				<p class="line">
					<span class="lb">Contact</span>
					{#if card.email}<a href="mailto:{card.email}">{card.email}</a>{/if}
					{#if card.email && card.phone}<span aria-hidden="true"> · </span>{/if}
					{#if card.phone}<a href={telHref(card.phone)}>{card.phone}</a>{/if}
				</p>
			{/if}
		{/if}
	</div>
	{#snippet footer()}
		{#if card?.href}
			<Button variant="secondary" href={card.href} onclick={() => (open = false)}>
				View profile
			</Button>
		{/if}
		{#if onmention && !me}
			<Button
				variant="secondary"
				onclick={() => {
					open = false;
					onmention(person?.first ?? name);
				}}
			>
				Mention
			</Button>
		{/if}
		{#if pid && !me}
			<Button variant="secondary" onclick={() => void toggleMute()}>
				{isMuted ? 'Unmute for me' : 'Mute for me'}
			</Button>
		{/if}
		{#if onmessage && !me && pid}
			<Button
				onclick={() => {
					open = false;
					onmessage(pid);
				}}
			>
				Message
			</Button>
		{/if}
	{/snippet}
</Sheet>

<style>
	.card {
		display: grid;
		gap: var(--s-2);
	}
	.banner {
		height: calc(var(--s-16) * 1.5);
		border-radius: var(--r-sm);
		background: var(--huebg);
	}
	.face {
		margin: calc(var(--s-12) * -1) 0 0 var(--s-4);
		padding: var(--s-1);
		justify-self: start;
		border-radius: var(--r-pill);
		background: var(--card);
	}
	.nm {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: var(--s-1) 0 0;
		color: var(--ink);
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.you {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.state,
	.where {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.chips li {
		padding: var(--s-h) var(--s-2);
		border: 1px solid var(--hue); /* raw-ok: a hairline outline, the word carries the meaning too */
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--hue);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	/* Trained jobs and leaders are filled; a job still being learnt is outlined and says so. */
	.chips li.filled {
		background: var(--huebg);
	}
	.status {
		margin: 0;
		color: var(--ink);
		font-size: var(--t-base);
		font-style: normal;
	}
	.game {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.lv {
		display: grid;
		margin: 0;
		line-height: var(--lh-body);
	}
	.lv strong {
		color: var(--ink);
		font-size: var(--t-base);
	}
	.lv span {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.badges {
		display: grid;
		grid-template-columns: repeat(
			auto-fill,
			minmax(8.5rem, 1fr)
		); /* raw-ok: a fluid badge grid minimum */
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.badges li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.line,
	.bio {
		display: grid;
		gap: var(--s-h);
		margin: 0;
		font-size: var(--t-base);
		line-height: var(--lh-body);
		overflow-wrap: anywhere;
	}
	.lb {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
</style>
