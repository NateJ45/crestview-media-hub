<script lang="ts">
	// Chat settings, the leaders' sections (build A1, DESIGN.md "Chat settings"): Overview (a room's
	// name and topic, through the room's own `rename` and `topic` actions), Rooms, Emoji and GIF
	// shelf (the shared actions in server/chat-manage.ts, drawn by `ChatManage`), Moderation (open
	// reports, hidden messages with Show again, a link to oversight, and the storage chat files and
	// pictures take, build A2) and Voice cap (the month's
	// minutes against the cap, changed in Links and checks). Every action is checked again on the server.
	import { enhance } from '$app/forms';
	import type { ShelfGif } from '#lib/chat.js';
	import { clock } from '#lib/chat-ui.js';
	import { sizeWords } from '#lib/chat-attach.js';
	import type { TeamId } from '#lib/teams.js';
	import { TEAM_LABELS } from '#lib/teams.js';
	import Button from '../../ui/Button.svelte';
	import Meter from '../../ui/Meter.svelte';
	import SettingRow from '../../ui/SettingRow.svelte';
	import SettingsGroup from '../../ui/SettingsGroup.svelte';
	import ChatManage from '../ChatManage.svelte';
	import RoomEdit from '../RoomEdit.svelte';

	type Managed = {
		mayCreate: (TeamId | 'everyone')[];
		custom: { id: string; label: string; team: TeamId | null; topic: string }[];
		manageShelf: {
			emoji: { id: string; code: string; label: string; url: string }[];
			gifs: ShelfGif[];
		} | null;
	};

	let {
		section,
		managed = null,
		moderation = null,
		voiceCap = null,
		oversee = false,
		form = null
	}: {
		section: string;
		managed?: Managed | null;
		moderation?: {
			reports: number;
			hidden: { id: number; room: string; who: string; at: string; words: string }[];
			storage?: { files: number; fileBytes: number; pictures: number; pictureBytes: number };
		} | null;
		voiceCap?: { on: boolean; cap: number; minutes: number; joins: number } | null;
		oversee?: boolean;
		form?: { form?: string; problem?: string; done?: string } | null;
	} = $props();

	let editing = $state<{ room: string; what: 'rename' | 'topic'; value: string } | null>(null);
	let editOpen = $state(false);
	let busy = $state<number | null>(null);
	const hiddenSays = $derived(form?.form === 'hidden' ? form : null);
</script>

{#if section === 'overview' && managed}
	<SettingsGroup
		title="Rooms you look after"
		help="Team rooms and the Leaders room keep their names; their topic line is set in the room's own menu."
	>
		{#each managed.custom as r (r.id)}
			<SettingRow
				label="#{r.label}"
				hint={r.topic ? r.topic : `${r.team ? TEAM_LABELS[r.team] : 'Everyone'}, no topic yet`}
				stack
			>
				<div class="acts">
					<Button
						variant="secondary"
						size="sm"
						onclick={() => {
							editing = { room: r.id, what: 'rename', value: r.label };
							editOpen = true;
						}}
					>
						Rename
					</Button>
					<Button
						variant="secondary"
						size="sm"
						onclick={() => {
							editing = { room: r.id, what: 'topic', value: r.topic };
							editOpen = true;
						}}
					>
						Edit the topic
					</Button>
				</div>
			</SettingRow>
		{:else}
			<SettingRow
				label="No rooms of your own yet"
				hint="Make one under Rooms."
				href="/my/chat/settings/rooms"
				value="Rooms"
			/>
		{/each}
	</SettingsGroup>
	{#if editing}
		<RoomEdit bind:open={editOpen} room={editing.room} what={editing.what} value={editing.value} />
	{/if}
{:else if (section === 'rooms' || section === 'emoji' || section === 'gifs') && managed}
	<ChatManage data={managed} {form} only={section} />
{:else if section === 'moderation' && moderation}
	<SettingsGroup
		title="Reports"
		state={moderation.reports ? `${moderation.reports} open` : 'None open'}
	>
		<SettingRow
			label={moderation.reports
				? `${moderation.reports} ${moderation.reports === 1 ? 'report waits' : 'reports wait'} for a leader`
				: 'Nothing waiting'}
			hint="Reports are settled from Needs you, one decision per message."
			href="/admin"
			value="Needs you"
		/>
		{#if oversee}
			<SettingRow
				label="Chat oversight"
				hint="Every room with its counts, and the full record."
				href="/admin/feedback?show=chat"
				value="Open"
			/>
		{/if}
	</SettingsGroup>
	{#if moderation.storage}
		{@const st = moderation.storage}
		<SettingsGroup
			title="Storage"
			state={sizeWords(st.fileBytes + st.pictureBytes)}
			help="What chat keeps in the hub's storage. Nothing is deleted: archived files stop counting."
		>
			<SettingRow label="Files" hint="Documents, audio, video, ZIP files and voice messages">
				<span class="amount">{st.files} · {sizeWords(st.fileBytes)}</span>
			</SettingRow>
			<SettingRow label="Pictures" hint="Pictures posted one at a time">
				<span class="amount">{st.pictures} · {sizeWords(st.pictureBytes)}</span>
			</SettingRow>
		</SettingsGroup>
	{/if}
	<SettingsGroup
		title="Hidden messages"
		help="The newest 20. Nothing is deleted: Show again puts a message back as it was."
	>
		{#each moderation.hidden as h (h.id)}
			<SettingRow
				label="{h.who} in {h.room}"
				hint={h.words ? `${clock(h.at)}: ${h.words}` : `Hidden at ${clock(h.at)}`}
				stack
			>
				<form
					method="POST"
					action="?/unhide"
					use:enhance={() => {
						busy = h.id;
						return async ({ update }) => {
							await update();
							busy = null;
						};
					}}
				>
					<input type="hidden" name="id" value={h.id} />
					<Button type="submit" variant="secondary" size="sm" busy={busy === h.id}>
						Show again
					</Button>
				</form>
			</SettingRow>
		{:else}
			<SettingRow label="No hidden messages" hint="When a leader hides a message, it shows here." />
		{/each}
	</SettingsGroup>
	{#if hiddenSays?.problem}
		<p class="say problem" role="alert">{hiddenSays.problem}</p>
	{:else if hiddenSays?.done}
		<p class="say" role="status">{hiddenSays.done}</p>
	{/if}
{:else if section === 'voicecap' && voiceCap}
	<SettingsGroup title="This month" state={voiceCap.on ? 'Voice on' : 'Voice off'} pad="body">
		<p class="big">
			<strong>{voiceCap.minutes.toLocaleString('en-GB')}</strong>
			of {voiceCap.cap.toLocaleString('en-GB')} voice minutes used
		</p>
		<Meter
			value={Math.min(voiceCap.minutes, voiceCap.cap)}
			max={voiceCap.cap}
			label="Voice minutes used this month"
		/>
		<p class="note">
			{voiceCap.joins.toLocaleString('en-GB')}
			{voiceCap.joins === 1 ? 'join' : 'joins'} so far. When the month reaches the cap, voice rests until
			the 1st and rooms say so calmly. Counts only, never who.
		</p>
		<div class="acts">
			<Button variant="secondary" href="/admin/switches?show=links">
				Change the cap in Links and checks
			</Button>
		</div>
	</SettingsGroup>
{/if}

<style>
	.amount {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.say {
		margin: 0;
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.problem {
		font-weight: var(--w-semi);
	}
	.big {
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-base);
	}
	.big strong {
		color: var(--ink);
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.note {
		margin: var(--s-3) 0;
		max-width: var(--measure-form);
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
</style>
