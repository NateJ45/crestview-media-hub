<script lang="ts">
	// Mounted once in the team frame while chat is open to the person (docs/REFERENCE.md "Team chat",
	// "Notifications"): while the hub is open somewhere other than chat, a message that lands for the
	// person (their level and mutes already applied on the server) shows as a toast with the sender's
	// first name and first words, and the tab title carries the unread count. The toast store is the
	// one overlay place, so it never shows beside a tour step or a moment. A short chime plays only
	// when the person turned sounds on. Quiet during a live run and at the booth.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { toast } from '#lib/toast.svelte.js';
	import { toastsAfter } from '#lib/chat-me.js';
	import { tabTitle } from '#lib/chat-tab-title.js';
	import { setMentionMark } from '#lib/chat-favicon.js';

	let { unread = 0, mentions = 0 }: { unread?: number; mentions?: number } = $props();

	const POLL_MS = 45_000;
	const QUIET = ['/my/live', '/my/here', '/my/checklist', '/my/chat'];
	let after = -1;
	let busy = false;
	const quiet = $derived(QUIET.some((p) => page.url.pathname.startsWith(p)));

	let ctx: AudioContext | null = null;
	function chime() {
		try {
			ctx ??= new AudioContext();
			const t = ctx.currentTime;
			const g = ctx.createGain();
			g.gain.setValueAtTime(0.0001, t);
			g.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
			g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
			g.connect(ctx.destination);
			for (const [f, d] of [
				[660, 0],
				[880, 0.12]
			] as const) {
				const o = ctx.createOscillator();
				o.frequency.value = f;
				o.connect(g);
				o.start(t + d);
				o.stop(t + d + 0.18);
			}
		} catch {
			// no audio here: nothing to say
		}
	}

	async function poll() {
		if (busy || document.visibilityState !== 'visible') return;
		busy = true;
		try {
			const res = await toastsAfter(after);
			if (!res) return;
			const first = after < 0;
			after = Math.max(after, res.newest);
			if (first || quiet) return;
			for (const t of res.toasts)
				toast.show({
					message: `${t.who}: ${t.words}`.slice(0, 140),
					link: { label: 'Open', onclick: () => void goto(t.href) },
					duration: 7000
				});
			if (res.toasts.length && res.sounds) chime();
		} finally {
			busy = false;
		}
	}

	onMount(() => {
		void poll();
		const timer = setInterval(poll, POLL_MS);
		const visible = () => void poll();
		document.addEventListener('visibilitychange', visible);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', visible);
		};
	});

	// Quiet screens still move the marker so a stale toast never lands after leaving them.
	$effect(() => {
		if (quiet) void poll();
	});

	$effect(() => {
		const base = document.title.replace(/^\(\d+\+?\)\s+/, '');
		document.title = tabTitle(base, unread);
	});

	// The tab's icon wears a dot while something names this person (beside the title's count).
	$effect(() => {
		void setMentionMark(mentions > 0);
		return () => void setMentionMark(false);
	});
</script>
