<script lang="ts">
	// The one conversation menu (DESIGN.md "Context menus", "The chat rail's own choices"): what a
	// right-click or a long press offers on a room or a direct message, wherever its row is drawn
	// (the rail, the Messages list). Open it, open it in a new tab, copy its link; mark it read or
	// unread; pin it to the top; what it tells you about and mute (the same `saveRoomPref` as the
	// bell in the room, which is also where it is turned back on); and for a direct message hide
	// it until someone writes in it, or leave it (the same confirm and action as the room's own
	// header menu). Every choice is the person's own view, kept on the server, never this browser.
	import { goto, invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { markRoom, saveRoomPlace, saveRoomPref } from '#lib/chat-me.js';
	import {
		LEVELS,
		LEVEL_WORDS,
		MUTES,
		muted,
		type Level,
		type MuteChoice
	} from '#lib/chat-prefs.js';
	import { roomHref } from '#lib/chat-ui.js';
	import { toast } from '#lib/toast.svelte.js';
	import { roomMarks } from '#lib/chat-marks.svelte.js';
	import { NETWORK_WORDS } from '#lib/forms/enhance.js';
	import ConfirmSheet from '../ui/ConfirmSheet.svelte';
	import { linkMenu } from '../ui/context-menu.svelte.js';

	const dmPath = '/my/chat/dm';
	const current = (id: string) => page.params.room === id;

	// Mute for 15 minutes, 1 hour, 8 hours, 24 hours or until the person turns it back on (the same
	// `saveRoomPref` as the bell in the room); "Unmute" takes it off. The person's own view only.
	function mute(id: string, label: string, choice: MuteChoice) {
		const words =
			choice === 'off'
				? ''
				: choice === 'forever'
					? 'until you turn it back on'
					: (MUTES.find((m) => m.value === choice)?.label.toLowerCase() ?? '');
		void saveRoomPref(id, { mute: choice }).then(async (ok) => {
			if (ok) await invalidate('chat:rooms');
			toast.show(
				ok
					? {
							message: choice === 'off' ? `${label} is unmuted.` : `${label} is muted ${words}.`,
							tone: 'ok'
						}
					: { message: 'That could not be saved. Please try again.', tone: 'error' }
			);
		});
	}
	// What this room tells you about: the four levels of the room's own bell, by the same save.
	function notify(id: string, label: string, level: Level) {
		const words = LEVEL_WORDS[level].toLowerCase();
		void saveRoomPref(id, { level }).then((ok) =>
			toast.show(
				ok
					? { message: `${label} now tells you about: ${words}.`, tone: 'ok' }
					: { message: 'That could not be saved. Please try again.', tone: 'error' }
			)
		);
	}
	const NOT_SAVED = {
		message: 'That could not be saved. Please try again.',
		tone: 'error'
	} as const;
	async function place(id: string, change: { pin?: boolean; hide?: boolean }, words: string) {
		if (!(await saveRoomPlace(id, change))) return toast.show(NOT_SAVED);
		await invalidate('chat:rooms');
		toast.show({
			message: words,
			tone: 'ok',
			undo: async () => {
				const back = change.pin !== undefined ? { pin: !change.pin } : { hide: !change.hide };
				if (!(await saveRoomPlace(id, back))) throw new Error(NOT_SAVED.message);
				await invalidate('chat:rooms');
			}
		});
	}
	// Shown at once through the shared overlay (`roomMarks`); the reloaded rooms replace it.
	async function mark(id: string, read: boolean) {
		roomMarks.pending[id] = read ? 0 : 1;
		try {
			if (!(await markRoom(id, read)))
				toast.show({ message: 'There is nothing new in it to mark.', tone: 'info' });
			await invalidate('chat:rooms');
		} catch {
			toast.show({ message: NETWORK_WORDS, tone: 'error' });
		} finally {
			delete roomMarks.pending[id];
		}
	}
	let leaving = $state<{ id: string; label: string } | null>(null);
	let leaveOpen = $state(false);
	async function leave() {
		const id = leaving?.id;
		if (!id) return;
		const res = await fetch(`/my/chat/r/${encodeURIComponent(id)}?/leave`, {
			method: 'POST',
			body: new FormData(),
			headers: { 'x-sveltekit-action': 'true' }
		}).catch(() => null);
		leaveOpen = false;
		if (!res?.ok) return toast.show(NOT_SAVED);
		await invalidate('chat:rooms');
		if (current(id)) await goto(dmPath);
	}

	type Row = { id: string; unread: number; pinned?: boolean; muteUntil?: string };
	const roomNotify = (id: string, label: string, until?: string) => [
		!current(id) &&
			LEVELS.map((l) => ({
				label: `Tell me about: ${LEVEL_WORDS[l].toLowerCase()}`,
				icon: 'bell' as const,
				onselect: () => notify(id, label, l)
			})),
		!current(id) &&
			(muted(until)
				? [{ label: 'Unmute', icon: 'bell' as const, onselect: () => mute(id, label, 'off') }]
				: MUTES.map((m) => ({
						label: `Mute ${m.label.toLowerCase()}`,
						icon: 'bell' as const,
						onselect: () => mute(id, label, m.value)
					})))
	];

	/** Hide a direct message until someone writes in it (the row's own hide button, and the menu). */
	export function hide(id: string) {
		void place(id, { hide: true }, 'Hidden. It comes back when someone writes in it.');
	}

	/** The menu of one conversation row; `dm` adds Hide and Leave. */
	export function menu(r: Row, label: string, dm = false) {
		return linkMenu(
			label,
			roomHref(r.id),
			[
				r.unread > 0 && {
					label: 'Mark as read',
					icon: 'check' as const,
					onselect: () => void mark(r.id, true)
				},
				r.unread === 0 &&
					!current(r.id) && {
						label: 'Mark unread',
						icon: 'eye-off' as const,
						onselect: () => void mark(r.id, false)
					},
				{
					label: r.pinned ? 'Unpin' : 'Pin to top',
					icon: 'pushpin' as const,
					onselect: () =>
						void place(
							r.id,
							{ pin: !r.pinned },
							r.pinned ? `${label} is back in its usual place.` : `${label} is pinned to the top.`
						)
				}
			],
			...roomNotify(r.id, label, r.muteUntil),
			dm && [
				{
					label: 'Hide conversation',
					icon: 'eye-off' as const,
					onselect: () =>
						void place(r.id, { hide: true }, 'Hidden. It comes back when someone writes in it.')
				},
				{
					label: 'Leave conversation',
					danger: true,
					onselect: () => {
						leaving = { id: r.id, label };
						leaveOpen = true;
					}
				}
			]
		);
	}
</script>

<ConfirmSheet
	bind:open={leaveOpen}
	title="Leave this conversation?"
	confirmLabel="Leave conversation"
	onconfirm={leave}
>
	<p>It leaves your list. The messages stay for the others. Start it again any time.</p>
</ConfirmSheet>
