<script lang="ts">
	// Chat settings, the person's own sections (build A1, DESIGN.md "Chat settings"): My profile,
	// Privacy and DMs, Notifications, Appearance, Accessibility, Voice and Keybinds. Every choice is
	// the person's own, kept in D1 through /my/chat/me (never localStorage) and saved as it changes,
	// with a small "Saved" beside it. Notifications only stores the choices here: build B uses them
	// to decide what reaches a phone. The microphone is the one choice kept on the device (Voice).
	import { invalidate } from '$app/navigation';
	import { MAX_STATUS } from '#lib/chat-status.js';
	import { page } from '$app/state';
	import { firstNameOf } from '#lib/chat.js';
	import {
		DEFAULT_PREFS,
		LEVELS,
		LEVEL_WORDS,
		MUTES,
		muted,
		muteUntil,
		type ChatPrefs,
		type Level
	} from '#lib/chat-prefs.js';
	import { savePrefs, saveRoomPref, saveStatus } from '#lib/chat-me.js';
	import { clock, type RoomItem } from '#lib/chat-ui.js';
	import Button from '../../ui/Button.svelte';
	import Field from '../../ui/Field.svelte';
	import Segmented from '../../ui/Segmented.svelte';
	import SettingRow from '../../ui/SettingRow.svelte';
	import SettingsGroup from '../../ui/SettingsGroup.svelte';
	import ChatAvatar from '../ChatAvatar.svelte';
	import KeysList from '../KeysList.svelte';
	import PresenceSection from './PresenceSection.svelte';
	import VoiceSection from './VoiceSection.svelte';

	type RoomPref = { level: Level | null; muteUntil: string | null };

	let {
		section,
		roomPrefs = null
	}: { section: string; roomPrefs?: Record<string, RoomPref> | null } = $props();

	const uid = $props.id();
	const mine = $derived(
		(page.data.chatMe as { pid?: string; chip?: string; prefs?: ChatPrefs } | undefined) ?? {}
	);
	const me = $derived(
		typeof page.data.rota === 'string' && page.data.rota ? firstNameOf(page.data.rota) : ''
	);
	const voiceOn = $derived(!!page.data.voice);
	// `dms` is null while direct messages are off, or for someone who has none (under 18).
	const dmsOn = $derived(!!(page.data.chatRooms as { dms?: unknown } | undefined)?.dms);

	// ---------- the person's choices ----------
	let prefs = $state<ChatPrefs>({ ...DEFAULT_PREFS });
	$effect.pre(() => {
		prefs = { ...DEFAULT_PREFS, ...mine.prefs };
	});
	let saved = $state('');
	let problem = $state('');
	let clear: ReturnType<typeof setTimeout> | undefined;

	async function change<K extends keyof ChatPrefs>(key: K, value: ChatPrefs[K]) {
		const before = prefs[key];
		prefs[key] = value;
		problem = '';
		const back = await savePrefs({ [key]: value } as Partial<ChatPrefs>);
		if (!back) {
			prefs[key] = before;
			problem = 'That did not save. Try again in a moment.';
			return;
		}
		prefs = back;
		saved = key;
		clearTimeout(clear);
		clear = setTimeout(() => (saved = ''), 2000);
		await invalidate('chat:rooms');
	}

	// ---------- a status in your own words (My profile) ----------
	// svelte-ignore state_referenced_locally
	let status = $state(String((mine as { status?: string }).status ?? ''));
	let statusProblem = $state('');
	async function saveStatusWords(e: Event) {
		e.preventDefault();
		statusProblem = '';
		const why = await saveStatus(status, {
			emoji: (mine as { statusEdit?: { emoji?: string } }).statusEdit?.emoji ?? ''
		});
		if (why) {
			statusProblem = why;
			return;
		}
		saved = 'status';
		clearTimeout(clear);
		clear = setTimeout(() => (saved = ''), 2000);
		await invalidate('chat:rooms');
	}

	// ---------- per room (Notifications) ----------
	const rooms = $derived(
		((page.data.chatRooms as { rooms?: RoomItem[] } | undefined)?.rooms ?? []).filter(
			(r) => r.kind !== 'thread'
		)
	);
	let levels = $state<Record<string, RoomPref>>({});
	$effect.pre(() => {
		levels = { ...(roomPrefs ?? {}) };
	});
	let roomSaved = $state('');

	async function setRoom(id: string, change: { level?: string; mute?: string }) {
		problem = '';
		if (change.mute === 'until') return;
		const ok = await saveRoomPref(id, {
			...(change.level !== undefined ? { level: change.level || null } : {}),
			...(change.mute !== undefined ? { mute: change.mute } : {})
		});
		if (!ok) {
			problem = 'That did not save. Try again in a moment.';
			return;
		}
		const cur = levels[id] ?? { level: null, muteUntil: null };
		levels[id] = {
			level: change.level !== undefined ? ((change.level || null) as Level | null) : cur.level,
			muteUntil: change.mute === undefined ? cur.muteUntil : (muteUntil(change.mute) ?? null)
		};
		roomSaved = id;
		clearTimeout(clear);
		clear = setTimeout(() => (roomSaved = ''), 2000);
	}

	const levelOptions = $derived(LEVELS.map((l) => ({ value: l, label: LEVEL_WORDS[l] })));
	const roomLevelOptions = $derived([
		{ value: '', label: `Default: ${LEVEL_WORDS[prefs.roomLevel]}` },
		...levelOptions
	]);
	const muteOptions = [
		{ value: 'off', label: 'Not muted' },
		...MUTES.map((m) => ({ value: m.value, label: m.label }))
	];
	/** A timed mute that is still on shows as its own choice, "Muted until 3:00 pm". */
	const muteValue = (until: string | null) =>
		!muted(until) ? 'off' : until === 'forever' ? 'forever' : 'until';
	const muteOptionsFor = (until: string | null) =>
		muteValue(until) === 'until' && until
			? [{ value: 'until', label: `Muted until ${clock(until)}` }, ...muteOptions]
			: muteOptions;
	const roomMeta = (r: RoomItem) =>
		r.kind === 'dm'
			? 'Direct message'
			: r.kind === 'sunday'
				? 'Sunday crew'
				: r.kind === 'leaders'
					? 'Leaders'
					: 'Room';
</script>

{#if problem}<p class="problem" role="alert">{problem}</p>{/if}

{#if section === 'profile'}
	<SettingsGroup title="How the team sees you" pad="body">
		<div class="me">
			<ChatAvatar name={me} pid={mine.pid} size="lg" />
			<div class="me-words">
				<strong class="me-name">{me}</strong>
				{#if mine.chip}<span class="me-chip">{mine.chip}</span>{/if}
			</div>
		</div>
		<p class="note">
			Your picture, words and what you share come from your profile in the team directory, so chat
			and the directory always match.
		</p>
		<form class="status" onsubmit={saveStatusWords}>
			<Field
				id="{uid}-status"
				label="Status"
				bind:value={status}
				maxlength={MAX_STATUS}
				hint="A few words in your own voice, like Learning the desk. No dates: away dates stay on the Away page."
				error={statusProblem}
			/>
			<div class="acts">
				<Button type="submit" variant="secondary">Save status</Button>
				{#if saved === 'status'}<span class="ok" role="status">Saved</span>{/if}
			</div>
		</form>
		<div class="acts">
			<Button href="/my/details">Edit your profile</Button>
			<Button variant="secondary" href="/my/team/people">Open the team directory</Button>
		</div>
	</SettingsGroup>
{:else if section === 'privacy'}
	<SettingsGroup title="Being seen" pad="body">
		<PresenceSection />
	</SettingsGroup>
	{#if dmsOn}
		<SettingsGroup title="Direct messages">
			<SettingRow
				label="Who may start a conversation with you"
				hint="Leaders can always reach you, and conversations you are already in carry on."
				saved={saved === 'dmFrom'}
				stack
			>
				<Segmented
					name="{uid}-dm"
					legend="Who may start a conversation with you"
					value={prefs.dmFrom}
					options={[
						{ value: 'team', label: 'Anyone in the team' },
						{ value: 'leaders', label: 'Only leaders' }
					]}
					onchange={(v) => void change('dmFrom', v as ChatPrefs['dmFrom'])}
				/>
			</SettingRow>
		</SettingsGroup>
	{/if}
{:else if section === 'notifications'}
	<SettingsGroup title="Unless a room says otherwise">
		<SettingRow
			label="Rooms"
			hint="What should reach you from team rooms and crews."
			saved={saved === 'roomLevel'}
			stack
		>
			<Segmented
				name="{uid}-room"
				legend="Rooms"
				value={prefs.roomLevel}
				options={levelOptions}
				onchange={(v) => void change('roomLevel', v as Level)}
			/>
		</SettingRow>
		{#if dmsOn}
			<SettingRow
				label="Direct messages"
				hint="What should reach you from conversations."
				saved={saved === 'dmLevel'}
				stack
			>
				<Segmented
					name="{uid}-dml"
					legend="Direct messages"
					value={prefs.dmLevel}
					options={levelOptions}
					onchange={(v) => void change('dmLevel', v as Level)}
				/>
			</SettingRow>
		{/if}
	</SettingsGroup>
	<SettingsGroup title="In the hub">
		<SettingRow
			label="Sound"
			hint={prefs.sounds
				? 'On: a short chime when a message reaches you while the hub is open.'
				: 'Off: messages arrive quietly.'}
			saved={saved === 'sounds'}
		>
			<Segmented
				name="{uid}-snd"
				legend="Sound"
				value={prefs.sounds ? 'on' : 'off'}
				options={[
					{ value: 'off', label: 'Off' },
					{ value: 'on', label: 'On' }
				]}
				onchange={(v) => void change('sounds', v === 'on')}
			/>
		</SettingRow>
		<SettingRow
			label="Enter key"
			hint={prefs.enterNewLine
				? 'Enter makes a new line; Ctrl+Enter (or Cmd+Enter) sends. On a touch screen Enter is always a new line.'
				: 'Enter sends; Shift+Enter makes a new line. On a touch screen Enter is always a new line.'}
			saved={saved === 'enterNewLine'}
		>
			<Segmented
				name="{uid}-enter"
				legend="Enter key"
				value={prefs.enterNewLine ? 'line' : 'send'}
				options={[
					{ value: 'send', label: 'Sends' },
					{ value: 'line', label: 'New line' }
				]}
				onchange={(v) => void change('enterNewLine', v === 'line')}
			/>
		</SettingRow>
		<SettingRow
			label="Link previews"
			hint={prefs.linkPreviews
				? 'On: a link shows a small card with its title and picture.'
				: 'Off: links stay plain links, with no card under the message.'}
			saved={saved === 'linkPreviews'}
		>
			<Segmented
				name="{uid}-lp"
				legend="Link previews"
				value={prefs.linkPreviews ? 'on' : 'off'}
				options={[
					{ value: 'on', label: 'Show' },
					{ value: 'off', label: 'Hide' }
				]}
				onchange={(v) => void change('linkPreviews', v === 'on')}
			/>
		</SettingRow>
		<SettingRow
			label="Mark a room read"
			hint={prefs.readWhen === 'end'
				? 'When you reach the newest message. Until then the room keeps its unread count.'
				: 'As soon as you open the room.'}
			saved={saved === 'readWhen'}
		>
			<Segmented
				name="{uid}-rw"
				legend="Mark a room read"
				value={prefs.readWhen}
				options={[
					{ value: 'open', label: 'When I open it' },
					{ value: 'end', label: 'At the end' }
				]}
				onchange={(v) => void change('readWhen', v as ChatPrefs['readWhen'])}
			/>
		</SettingRow>
		<SettingRow
			label="Saved messages"
			hint="The messages you saved to come back to. Only you see them."
		>
			<Button variant="secondary" href="/my/chat/saved">Open saved messages</Button>
		</SettingRow>
	</SettingsGroup>
	<SettingsGroup
		title="Each room"
		help="These decide the Chat badge, the pop-up in the hub and alerts on your phone. A phone alert names the place only, never the person or the words."
	>
		{#each rooms as r (r.id)}
			{@const cur = levels[r.id] ?? { level: null, muteUntil: null }}
			<SettingRow
				label={r.kind === 'dm' || r.kind === 'sunday' || r.kind === 'ask' ? r.label : `#${r.label}`}
				hint={muted(cur.muteUntil) ? `${roomMeta(r)}, muted` : roomMeta(r)}
				saved={roomSaved === r.id}
				stack
			>
				<div class="room-pick">
					<Field
						id="{uid}-l-{r.id}"
						label="What reaches you"
						type="select"
						value={cur.level ?? ''}
						options={roomLevelOptions}
						onchange={(e: Event) =>
							void setRoom(r.id, { level: (e.currentTarget as HTMLSelectElement).value })}
					/>
					<Field
						id="{uid}-m-{r.id}"
						label="Mute"
						type="select"
						value={muteValue(cur.muteUntil)}
						options={muteOptionsFor(cur.muteUntil)}
						onchange={(e: Event) =>
							void setRoom(r.id, { mute: (e.currentTarget as HTMLSelectElement).value })}
					/>
				</div>
			</SettingRow>
		{:else}
			<SettingRow label="No rooms yet" hint="Rooms you can read show here." />
		{/each}
	</SettingsGroup>
{:else if section === 'appearance'}
	<SettingsGroup title="Messages">
		<SettingRow
			label="Message display"
			hint="Cozy shows faces and names; Compact fits more on the screen."
			saved={saved === 'density'}
			stack
		>
			<Segmented
				name="{uid}-den"
				legend="Message display"
				value={prefs.density}
				options={[
					{ value: 'cozy', label: 'Cozy' },
					{ value: 'compact', label: 'Compact' }
				]}
				onchange={(v) => void change('density', v as ChatPrefs['density'])}
			/>
		</SettingRow>
		<SettingRow
			label="Faces beside messages"
			hint={prefs.avatars ? 'On: each run of messages starts with a face.' : 'Off: names only.'}
			saved={saved === 'avatars'}
		>
			<Segmented
				name="{uid}-av"
				legend="Faces beside messages"
				value={prefs.avatars ? 'on' : 'off'}
				options={[
					{ value: 'on', label: 'On' },
					{ value: 'off', label: 'Off' }
				]}
				onchange={(v) => void change('avatars', v === 'on')}
			/>
		</SettingRow>
		<SettingRow label="Time" hint="How message times are written." saved={saved === 'clock24'}>
			<Segmented
				name="{uid}-clk"
				legend="Time"
				value={prefs.clock24 ? '24' : '12'}
				options={[
					{ value: '12', label: '9:30 am' },
					{ value: '24', label: '09:30' }
				]}
				onchange={(v) => void change('clock24', v === '24')}
			/>
		</SettingRow>
		<SettingRow
			label="Light or dark, and text size"
			hint="These follow the whole hub."
			href="/my/settings"
			value="Your settings"
		/>
	</SettingsGroup>
{:else if section === 'accessibility'}
	<SettingsGroup title="Motion and spacing">
		<SettingRow
			label="Play GIFs"
			hint={prefs.gifAutoplay
				? 'GIFs play a few times, then rest. Press one to play it again.'
				: 'GIFs stay still until you press Play.'}
			saved={saved === 'gifAutoplay'}
		>
			<Segmented
				name="{uid}-gif"
				legend="Play GIFs"
				value={prefs.gifAutoplay ? 'on' : 'off'}
				options={[
					{ value: 'on', label: 'Play' },
					{ value: 'off', label: 'Still' }
				]}
				onchange={(v) => void change('gifAutoplay', v === 'on')}
			/>
		</SettingRow>
		<SettingRow
			label="Reduced motion"
			hint="Chat follows your device: with reduced motion on there, nothing slides or bounces and GIFs start still."
		/>
		<SettingRow
			label="Space between messages"
			hint="Roomy adds a little more air between each message."
			saved={saved === 'spacing'}
			stack
		>
			<Segmented
				name="{uid}-sp"
				legend="Space between messages"
				value={prefs.spacing}
				options={[
					{ value: 'standard', label: 'Standard' },
					{ value: 'roomy', label: 'Roomy' }
				]}
				onchange={(v) => void change('spacing', v as ChatPrefs['spacing'])}
			/>
		</SettingRow>
	</SettingsGroup>
{:else if section === 'voice'}
	{#if voiceOn}
		<SettingsGroup
			title="Your microphone and speaker"
			help="The microphone you pick stays on this device; everything else follows you."
			pad="body"
		>
			<VoiceSection />
		</SettingsGroup>
	{:else}
		<SettingsGroup title="Voice" pad="body">
			<p class="note">Voice rooms are not switched on for you yet.</p>
		</SettingsGroup>
	{/if}
{:else if section === 'keybinds'}
	<SettingsGroup
		title="Keys"
		help="Press ? anywhere in chat, outside the message field, to see these."
		pad="body"
	>
		<KeysList />
	</SettingsGroup>
{/if}

<style>
	.problem {
		margin: 0;
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.me {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.me-words {
		display: grid;
		gap: var(--s-h);
	}
	.me-name {
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
	}
	.me-chip {
		justify-self: start;
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.note {
		margin: var(--s-3) 0 0;
		max-width: var(--measure-form);
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-3);
	}
	.room-pick {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
		gap: var(--s-2);
	}
</style>
