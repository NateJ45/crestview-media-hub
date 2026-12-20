<script lang="ts">
	// "Send the music" for one service (docs/FEATURE-RULES.md "Music files"), for people with
	// `worship.manage`. The button only opens this review: who gets it, each with a switch, and the
	// email itself. Nothing goes without the press inside it, and while sending is not switched on
	// the button and the sheet both say so and there is no Send button. The same rules as the order's
	// own Send (SendOrder): one row for the hub's pull, Cancel until it starts, once for the same music.
	import { invalidateAll } from '$app/navigation';
	import EmailPreview from '#lib/components/content/EmailPreview.svelte';
	import { Button, Field, Sheet, Switch } from '#lib/components/ui/index.js';
	import {
		MUSIC_GROUPS,
		MUSIC_GROUP_WORDS,
		MUSIC_OFF_WORDS,
		type MusicReview,
		type MusicSendView
	} from '#lib/music-send.js';
	import { peopleWords, sentWords } from '#lib/order-send.js';
	import { toast } from '#lib/toast.svelte.js';
	import { postOrder } from '../service/order/order-post.js';

	let {
		service,
		date,
		on,
		send = null,
		flush
	}: {
		service: { key: string; serviceId: string; service: string; title: string };
		date: string;
		/** Sending the music is switched on. */
		on: boolean;
		/** The latest press, if there was one. */
		send?: MusicSendView | null;
		/** Saves anything still waiting first; false when it could not. */
		flush?: () => Promise<boolean>;
	} = $props();

	let open = $state(false);
	let loading = $state(false);
	let sending = $state(false);
	let cancelling = $state(false);
	let review = $state<MusicReview | null>(null);
	let note = $state('');
	/** Switched here, against how each group starts. */
	let picked = $state<Record<string, boolean>>({});
	let problem = $state('');

	const post = (name: string, fields: Record<string, string | number> = {}) =>
		postOrder(name, { date, serviceId: service.serviceId, service: service.service, ...fields });
	const words = (r: Awaited<ReturnType<typeof post>>, or = 'That did not work. Try again.') =>
		String(((r.type === 'success' || r.type === 'failure') && r.data?.message) || or);

	async function load() {
		loading = true;
		problem = '';
		const r = await post('musicReview', { note });
		if (r.type === 'success' && r.data?.review) review = r.data.review as MusicReview;
		else problem = 'The list did not load. Try again.';
		loading = false;
	}
	async function start() {
		if (flush && !(await flush())) return;
		picked = {};
		open = true;
		await load();
	}

	const reachable = $derived(review?.people.filter((p) => p.reachable) ?? []);
	// Everyone on the service starts switched on; the rest of the team starts off.
	const isOn = (p: { key: string; group: string }) => picked[p.key] ?? p.group !== 'team';
	const chosen = $derived(reachable.filter(isOn));
	const noAddress = $derived(review?.people.filter((p) => !p.reachable) ?? []);
	const groups = $derived(
		MUSIC_GROUPS.map((g) => ({ g, people: reachable.filter((p) => p.group === g) })).filter(
			(x) => x.people.length
		)
	);
	const canSend = $derived(!!review?.on && !review.wait && chosen.length > 0 && !loading);

	async function go() {
		if (!review || sending) return;
		sending = true;
		const r = await post('musicSend', {
			people: JSON.stringify(chosen.map((p) => p.key)),
			count: chosen.length,
			sig: review.sig,
			note
		});
		if (r.type === 'success') {
			toast.show({ message: words(r), tone: 'ok' });
			open = false;
			note = '';
			await invalidateAll();
		} else {
			if (r.type === 'failure' && r.data?.review) review = r.data.review as MusicReview;
			problem = words(r);
		}
		sending = false;
	}
	async function cancel() {
		if (!send) return;
		cancelling = true;
		const r = await post('musicSendCancel', { id: send.id });
		toast.show({ message: words(r), tone: r.type === 'success' ? 'ok' : 'error' });
		await invalidateAll();
		cancelling = false;
	}

	const stateWords = $derived.by(() => {
		if (!send) return '';
		const n = peopleWords(send.recipients);
		if (send.state === 'waiting') return `The music goes to ${n} in the next few minutes.`;
		if (send.state === 'sending') return `The music is going out to ${n} now.`;
		if (send.state === 'stopped') return `The music was not sent: ${send.reason}.`;
		return `Music sent ${sentWords(send.at)} to ${n}.${send.changed ? ' Changed since it was sent.' : ''}`;
	});
	const offered = $derived(
		!send || send.state === 'stopped' || (send.changed && send.state === 'sent')
	);
</script>

<div class="send">
	{#if send}
		<p class="state" aria-live="polite">
			{#if send.test}<span class="tag">Test</span>{/if}
			{stateWords}
		</p>
		{#if send.state === 'waiting'}
			<Button variant="quiet" size="sm" busy={cancelling} busyLabel="Cancelling" onclick={cancel}>
				Cancel
			</Button>
		{/if}
	{/if}
	{#if offered}
		<Button variant="secondary" icon="mail" onclick={start}>
			{send?.state === 'sent' ? 'Send the new music' : 'Send the music'}
		</Button>
	{/if}
	{#if !on}<p class="state">Sending the music is not switched on yet.</p>{/if}
</div>

<Sheet bind:open title="Send the music" subtitle={service.title} size="tall">
	{#if problem}<p class="notice bad" role="alert">{problem}</p>{/if}
	{#if loading && !review}
		<p class="muted">Working out who gets it.</p>
	{:else if review}
		{#if !review.on}
			<p class="notice warn" role="status">{MUSIC_OFF_WORDS[review.off ?? 'sender']}</p>
		{:else if review.test}
			<p class="notice warn" role="status">
				<strong>Test mode: this goes only to the test address.</strong> None of it goes to the people
				below.
			</p>
		{/if}
		{#if review.wait}<p class="notice warn" role="status">{review.wait}</p>{/if}
		{#if review.unshown}
			<p class="notice warn" role="status">
				You have changes that are not on the page yet. This email has what the team can see now.
			</p>
		{/if}
		{#if review.on && review.left < chosen.length}
			<p class="notice warn" role="status">
				Only {review.left} emails are left today. The rest go tomorrow morning.
			</p>
		{/if}

		<h3>Who gets it <span>{chosen.length}</span></h3>
		{#each groups as { g, people } (g)}
			<section aria-label={MUSIC_GROUP_WORDS[g]}>
				<h4>{MUSIC_GROUP_WORDS[g]}</h4>
				<ul>
					{#each people as p (p.key)}
						<li>
							<span class="name">
								{p.name}
								{#if p.guardian}<span class="via">Goes to their parent or guardian</span>{/if}
							</span>
							<Switch
								box
								name="music-{p.key}"
								checked={isOn(p)}
								label="Send to {p.name}"
								onchange={(v: boolean) => (picked = { ...picked, [p.key]: v })}
							/>
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<p class="muted">Nobody to send it to: no band, choir or leader has an email on file.</p>
		{/each}
		{#if noAddress.length}
			<p class="muted">
				No email on file, so not counted: {noAddress.map((p) => p.name).join(', ')}.
			</p>
		{/if}

		<Field
			label="A line from you"
			id="music-note-{service.key}"
			type="textarea"
			max={300}
			optional
			bind:value={note}
			hint="Shown above the songs."
			onblur={load}
		/>

		<h3>What it looks like</h3>
		<div class="preview">
			<EmailPreview
				subject={review.preview.subject}
				preheader={review.preview.preheader}
				html={review.preview.html}
				frameTitle="The music email, {service.title}"
				dim={loading}
			/>
		</div>
	{/if}
	{#snippet footer()}
		<Button variant="quiet" onclick={() => (open = false)}>
			{review?.on ? 'Not now' : 'Close'}
		</Button>
		{#if review?.on}
			<Button icon="mail" busy={sending} busyLabel="Sending" disabled={!canSend} onclick={go}>
				Send to {peopleWords(chosen.length)}
			</Button>
		{/if}
	{/snippet}
</Sheet>

<style>
	/* Its parts sit in the editor's own row of buttons, the words under them. */
	.send {
		display: contents;
	}
	.send .state {
		order: 1;
		flex-basis: 100%;
		text-align: end;
	}
	/* On a phone the buttons start at the left, and so do their words. */
	@media (max-width: 639.98px) {
		.send .state {
			text-align: start;
		}
	}
	.preview {
		flex: none;
	}
	p,
	ul {
		margin: 0;
	}
	.state,
	.muted {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.tag {
		margin-inline-end: var(--s-1);
		padding: 0 var(--s-1);
		border-radius: var(--r-sm);
		background: var(--warnbg);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.notice {
		margin-bottom: var(--s-3);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		font-size: var(--t-sm);
	}
	.notice.warn {
		background: var(--warnbg);
		color: var(--ink);
	}
	.notice.bad {
		background: var(--badbg);
		color: var(--badink);
	}
	h3,
	h4 {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	h3 {
		margin: var(--s-4) 0 var(--s-2);
	}
	h3 span {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	h4 {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
	}
	ul {
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--row-list);
		border-bottom: 1px solid var(--ln);
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.via {
		display: block;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
