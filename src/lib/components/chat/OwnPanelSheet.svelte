<script lang="ts">
	// The own panel's popover (chat parity package 4): a status with an emoji and "clear after",
	// presence behind one row with an arrow (Online, Invisible, Do not disturb), and "Pause
	// notifications" for a while. Everything is the person's own and held in D1 (never localStorage);
	// the server cleans each value again. A status takes no links or dates.
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { MAX_STATUS } from '#lib/chat-status.js';
	import { PAUSES, STATUS_CLEARS } from '#lib/chat-quiet.js';
	import { saveDnd, savePause, saveStatus } from '#lib/chat-me.js';
	import { presence } from '#lib/chat-presence.svelte.js';
	import Button from '../ui/Button.svelte';
	import Field from '../ui/Field.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Icon from '../Icon.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	type Mine = {
		invisible?: boolean;
		statusEdit?: { text: string; emoji: string; until: string | null };
		quiet?: { pausedUntil: string | null; dnd: boolean };
	};
	const mine = $derived((page.data.chatMe as Mine | undefined) ?? {});
	const uid = $props.id();

	const QUICK = ['', '💬', '🎧', '📷', '🎥', '🙏', '📖', '🚗', '🤒', '🌴'];
	let text = $state('');
	let emoji = $state('');
	let clear = $state('day');
	let problem = $state('');
	let note = $state('');
	let presenceOpen = $state(false);

	$effect(() => {
		if (!open) return;
		text = mine.statusEdit?.text ?? '';
		emoji = mine.statusEdit?.emoji ?? '';
		problem = '';
		note = '';
	});

	const mode = $derived(mine.quiet?.dnd ? 'dnd' : mine.invisible ? 'invisible' : 'online');
	const modeWord = $derived(
		mode === 'dnd' ? 'Do not disturb' : mode === 'invisible' ? 'Invisible' : 'Online'
	);
	const pausedUntil = $derived(mine.quiet?.pausedUntil ?? null);
	const until = (iso: string) =>
		new Date(iso).toLocaleString('en-US', {
			timeZone: 'America/New_York',
			weekday: 'short',
			hour: 'numeric',
			minute: '2-digit'
		});

	async function done(msg: string) {
		note = msg;
		await invalidate('chat:rooms');
	}
	async function saveStatusNow(e: Event) {
		e.preventDefault();
		problem = '';
		const why = await saveStatus(text, { emoji, clear });
		if (why) problem = why;
		else await done(text || emoji ? 'Status saved.' : 'Status cleared.');
	}
	async function clearStatus() {
		text = '';
		emoji = '';
		const why = await saveStatus('');
		if (why) problem = why;
		else await done('Status cleared.');
	}
	async function pick(next: 'online' | 'invisible' | 'dnd') {
		const ok =
			(await presence.setInvisible(next === 'invisible')) && (await saveDnd(next === 'dnd'));
		if (ok) {
			presenceOpen = false;
			await done(`You are ${next === 'dnd' ? 'on Do not disturb' : next}.`);
		} else problem = 'That did not save. Try again in a moment.';
	}
	async function pause(length: string) {
		if (await savePause(length))
			await done(length === 'off' ? 'Notifications are back on.' : 'Notifications paused.');
		else problem = 'That did not save. Try again in a moment.';
	}
</script>

<Sheet bind:open title="You in chat" closeLabel="Close">
	<form class="stat" onsubmit={saveStatusNow}>
		<h3>Status</h3>
		<div class="emo" role="radiogroup" aria-label="Status emoji">
			{#each QUICK as e (e)}
				<button
					type="button"
					class="ebtn"
					role="radio"
					aria-checked={emoji === e}
					aria-label={e || 'No emoji'}
					onclick={() => (emoji = e)}
				>
					{#if e}{e}{:else}<Icon name="close" size={16} />{/if}
				</button>
			{/each}
		</div>
		<Field
			id="{uid}-s"
			label="What are you up to?"
			bind:value={text}
			maxlength={MAX_STATUS}
			hint="A few words. No links or dates."
			error={problem}
		/>
		<Field
			id="{uid}-c"
			type="select"
			label="Clear after"
			options={[...STATUS_CLEARS]}
			bind:value={clear}
		/>
		<div class="acts">
			<Button type="submit" variant="secondary">Save status</Button>
			{#if mine.statusEdit?.text || mine.statusEdit?.emoji}
				<Button type="button" variant="quiet" onclick={clearStatus}>Clear status</Button>
			{/if}
		</div>
	</form>

	<section class="blk" aria-labelledby="{uid}-p">
		<h3 id="{uid}-p">Presence</h3>
		<button
			type="button"
			class="row"
			aria-expanded={presenceOpen}
			aria-controls="{uid}-pl"
			onclick={() => (presenceOpen = !presenceOpen)}
		>
			<span>{modeWord}</span>
			<span class="arrow" class:up={presenceOpen} aria-hidden="true">
				<Icon name="chevron" size={16} />
			</span>
		</button>
		{#if presenceOpen}
			<div id="{uid}-pl" class="choices" role="radiogroup" aria-label="Presence">
				{#each [{ v: 'online', t: 'Online', h: 'Show as online while you are here.' }, { v: 'invisible', t: 'Invisible', h: 'Show as offline. You can still read and post.' }, { v: 'dnd', t: 'Do not disturb', h: 'No notices reach you. People see you as usual.' }] as c (c.v)}
					<button
						type="button"
						class="choice"
						role="radio"
						aria-checked={mode === c.v}
						onclick={() => pick(c.v as 'online' | 'invisible' | 'dnd')}
					>
						<span class="ct">{c.t}</span>
						<span class="ch">{c.h}</span>
					</button>
				{/each}
			</div>
		{/if}
	</section>

	<section class="blk" aria-labelledby="{uid}-n">
		<h3 id="{uid}-n">Pause notifications</h3>
		{#if pausedUntil}
			<p class="say">Paused until {until(pausedUntil)}.</p>
			<Button type="button" variant="secondary" onclick={() => pause('off')}>
				Resume notifications
			</Button>
		{:else}
			<div class="pauses">
				{#each PAUSES as p (p.value)}
					<Button type="button" variant="secondary" onclick={() => pause(p.value)}>
						{p.label}
					</Button>
				{/each}
			</div>
		{/if}
	</section>
	{#if note}<p class="say" role="status">{note}</p>{/if}
	<p class="say"><a href="/my/chat/settings">Chat settings</a></p>
</Sheet>

<style>
	.stat,
	.blk {
		display: grid;
		gap: var(--s-2);
		margin-bottom: var(--s-4);
	}
	h3 {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.emo {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.ebtn {
		display: grid;
		place-items: center;
		min-width: var(--s-10);
		min-height: var(--s-10);
		border: 1px solid var(--ln); /* raw-ok: a hairline round a choice */
		border-radius: var(--r-sm);
		background: var(--sf);
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.ebtn[aria-checked='true'],
	.choice[aria-checked='true'] {
		border-color: var(--btn);
		background: var(--sf2);
	}
	.acts,
	.pauses {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: var(--s-12);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln); /* raw-ok: a hairline round the presence row */
		border-radius: var(--r-sm);
		background: var(--sf);
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.arrow {
		display: inline-flex;
		transform: rotate(90deg);
	}
	.arrow.up {
		transform: rotate(-90deg);
	}
	.choices {
		display: grid;
		gap: var(--s-1);
	}
	.choice {
		display: grid;
		gap: 0;
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln); /* raw-ok: a hairline round a choice */
		border-radius: var(--r-sm);
		background: var(--sf);
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.ct {
		font-weight: var(--w-semi);
	}
	.ch,
	.say {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (pointer: coarse) {
		.ebtn,
		.row {
			min-height: var(--tap);
			min-width: var(--tap);
		}
	}
</style>
