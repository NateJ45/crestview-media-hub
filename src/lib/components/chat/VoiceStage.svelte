<script lang="ts">
	// The call's own view in its room (docs/REFERENCE.md "Team chat", "Voice rooms"; DESIGN.md "Voice rooms"):
	// one tile per person, a calm face in their name's hue (`toneOf`, never red or green) with the
	// avatar centred and the first name bottom left. Speaking is an outline that fades in while they
	// speak plus the word "Speaking"; muted is the mic-off glyph and the word. Past `STAGE_TILES`
	// people it becomes a stage: whoever spoke in the last few seconds as tiles on top, then
	// "Listening" as a dense grid of avatars and first names. The control dock is centred at the
	// foot: Hold to talk in a push-to-talk call, then Mute, Deafen, Settings and Leave (a word, never
	// red). Audio only: no video, camera or screen share, ever.
	import { untrack } from 'svelte';
	import Icon from '../Icon.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import ChatAvatar from './ChatAvatar.svelte';
	import VoiceTalk from './VoiceTalk.svelte';
	import VoiceSection from './settings/VoiceSection.svelte';
	import { voice } from '#lib/voice-client.svelte.js';
	import { toneOf } from '#lib/chat-ui.js';
	import { stageSplit, STAGE_TILES } from '#lib/voice.js';

	let { room, label }: { room: string; label: string } = $props();
	let settingsOpen = $state(false);

	const people = $derived(voice.people[room] ?? []);
	const speaks = (p: { id: string; me: boolean }) => !!voice.speaking[p.me ? 'me' : p.id];
	const speakingCount = $derived(people.filter(speaks).length);

	// When each person last spoke (ms), for the stage's Speaking row.
	let lastSpoke = $state<Record<string, number>>({});
	let now = $state(Date.now());
	$effect(() => {
		const on = people.filter(speaks).map((p) => p.id);
		if (!on.length) return;
		const t = Date.now();
		untrack(() => {
			const next = { ...lastSpoke };
			for (const id of on) next[id] = t;
			lastSpoke = next;
		});
	});
	$effect(() => {
		if (people.length <= STAGE_TILES) return;
		const timer = setInterval(() => (now = Date.now()), 2000);
		return () => clearInterval(timer);
	});
	const split = $derived(stageSplit(people, lastSpoke, now));
</script>

<section class="stage" aria-label="Voice call in {label}">
	<header class="top">
		<Icon name="waveform" size={18} stroke={2.2} />
		<div class="what">
			<h2>{label}</h2>
			<p aria-live="polite">
				{people.length === 1 ? '1 person' : `${people.length} people`} in the call{#if speakingCount},
					{speakingCount}
					speaking{/if}
			</p>
		</div>
		<button type="button" class="msgs" onclick={() => (voice.stageOpen = false)}>
			<Icon name="chat" size={16} stroke={2.2} />
			<span>Messages</span>
		</button>
	</header>

	<div class="body">
		{#if split.stage}
			<h3 class="sec">Speaking</h3>
			{#if split.speaking.length}
				<ul class="tiles">
					{#each split.speaking as p (p.id)}
						{@render tile(p)}
					{/each}
				</ul>
			{:else}
				<p class="quiet">Nobody is speaking right now.</p>
			{/if}
			<h3 class="sec">Listening · {split.listening.length}</h3>
			<ul class="crowd">
				{#each split.listening as p (p.id)}
					<li class="seat">
						<ChatAvatar name={p.name} />
						<span class="sn">
							{p.name}{#if p.me}<span class="you">(you)</span>{/if}
						</span>
						{#if p.muted}
							<span class="smu"><Icon name="mic-off" size={12} stroke={2.2} />Muted</span>
						{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<ul class="tiles" class:few={people.length <= 2}>
				{#each people as p (p.id)}
					{@render tile(p)}
				{/each}
			</ul>
		{/if}
	</div>

	<div class="dock">
		{#if voice.ptt}<div class="talk"><VoiceTalk /></div>{/if}
		<div class="ctl">
			<button
				type="button"
				class="db"
				aria-pressed={voice.muted}
				onclick={() => voice.toggleMute()}
			>
				<Icon name={voice.muted ? 'mic-off' : 'mic'} size={18} stroke={2.2} />
				<span>{voice.muted ? 'Muted' : 'Mute'}</span>
			</button>
			<button
				type="button"
				class="db"
				aria-pressed={voice.deafened}
				onclick={() => voice.toggleDeafen()}
			>
				<Icon name={voice.deafened ? 'headphones-off' : 'headphones'} size={18} stroke={2.2} />
				<span>{voice.deafened ? 'Deafened' : 'Deafen'}</span>
			</button>
			<button type="button" class="db" onclick={() => (settingsOpen = true)}>
				<Icon name="sliders" size={18} stroke={2.2} />
				<span>Settings</span>
			</button>
			<button type="button" class="db leave" onclick={() => voice.leave()}>
				<Icon name="phone-off" size={18} stroke={2.2} />
				<span>Leave</span>
			</button>
		</div>
	</div>
</section>

<Sheet bind:open={settingsOpen} title="Voice settings" side="right">
	<VoiceSection />
</Sheet>

{#snippet tile(p: { id: string; name: string; muted: boolean; me: boolean })}
	<li class="tile" class:on={speaks(p)} data-hue={toneOf(p.name)}>
		<ChatAvatar name={p.name} size="lg" />
		<span class="chip">
			{p.name}{#if p.me}<span class="you">(you)</span>{/if}
		</span>
		<span class="marks">
			{#if speaks(p)}<span class="mk">Speaking</span>{/if}
			{#if p.muted}
				<span class="mk"><Icon name="mic-off" size={14} stroke={2.2} />Muted</span>
			{/if}
		</span>
	</li>
{/snippet}

<style>
	.stage {
		container: stage / inline-size;
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
		min-width: 0;
		background: var(--bg);
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		flex: none;
		min-height: var(--s-12);
		padding: var(--s-2) var(--s-3);
		border-bottom: 1px solid var(--ln); /* raw-ok: the header hairline */
		color: var(--ink2);
	}
	.what {
		flex: 1;
		min-width: 0;
	}
	.what h2 {
		margin: 0;
		overflow: hidden;
		color: var(--ink);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.what p {
		margin: 0;
		font-size: var(--t-xs);
	}
	.msgs {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--sf2);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		cursor: pointer;
	}
	.body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: var(--s-3);
	}
	.sec {
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.sec:not(:first-child) {
		margin-top: var(--s-4);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--s-16) * 2)), 1fr));
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.tiles.few {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(var(--s-12) * 4)), 1fr));
	}
	.tile {
		position: relative;
		display: grid;
		place-items: center;
		aspect-ratio: 16 / 10;
		border-radius: var(--r-lg);
		background: var(--huebg);
		outline: var(--ring-w-2) solid transparent;
		outline-offset: calc(var(--ring-w-2) * -1);
	}
	.tile.on {
		outline-color: var(--hue);
	}
	.chip {
		position: absolute;
		inset-inline-start: var(--s-2);
		bottom: var(--s-2);
		max-width: calc(100% - var(--s-4));
		overflow: hidden;
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.you {
		margin-inline-start: var(--s-1);
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.marks {
		position: absolute;
		inset-inline-end: var(--s-2);
		top: var(--s-2);
		display: flex;
		gap: var(--s-1);
	}
	.mk {
		display: inline-flex;
		align-items: center;
		gap: var(--s-h);
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font-size: var(--t-xs);
	}
	.crowd {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(var(--s-16) + var(--s-4)), 1fr));
		gap: var(--s-3) var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.seat {
		display: grid;
		justify-items: center;
		gap: var(--s-1);
		min-width: 0;
	}
	.sn {
		max-width: 100%;
		overflow: hidden;
		font-size: var(--t-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.smu {
		display: inline-flex;
		align-items: center;
		gap: var(--s-h);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.dock {
		display: grid;
		justify-items: center;
		gap: var(--s-2);
		flex: none;
		padding: var(--s-2) var(--s-3) var(--s-3);
		border-top: 1px solid var(--ln); /* raw-ok: the dock hairline */
	}
	.talk {
		display: grid;
		width: min(100%, calc(var(--s-16) * 5));
	}
	.ctl {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--s-2);
	}
	.db {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		cursor: pointer;
	}
	.db[aria-pressed='true'] {
		box-shadow: var(--ring-firm);
	}
	.db.leave {
		background: var(--sf);
		box-shadow: var(--ring-firm);
	}
	.db:hover,
	.msgs:hover {
		box-shadow: var(--ring-firm);
	}
	.db:focus-visible,
	.msgs:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	@media (prefers-reduced-motion: no-preference) {
		.tile {
			transition: outline-color var(--dur-2) var(--ease-out);
		}
		.db,
		.msgs {
			transition: background var(--dur-1) var(--ease-out);
		}
	}
	/* A narrow call pane (a phone, or beside the messages): the dock's words fold to icons, labels kept for screen readers; Leave keeps its word. */
	@container stage (width < 560px) {
		/* raw-ok: the call pane's own width, not the window */
		.db span {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.db.leave span {
			position: static;
			width: auto;
			height: auto;
			clip-path: none;
		}
	}
</style>
