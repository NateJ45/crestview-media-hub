<script lang="ts">
	// "Send" for one order (docs/SERVICE-PAGE-PLAN.md section 4 "The send", slice 9), for people with
	// `worship.manage`. Nothing is ever sent from here without a leader's press inside the review:
	// the button only opens the sheet, which loads who will get it (a count and the names by group,
	// each with a switch), what it will look like (the email itself), and, in test mode, says plainly
	// that it goes only to the test address. The press stores one row for the hub's pull; Cancel
	// works until the pull starts it. After that the editor says "Sent ... to N people", and "Send an
	// update" appears only once the order has changed, behind the same review. With no sender, or
	// sending the order not switched on, the sheet says which and has no Send button. A press the
	// pull stopped reads "Not sent" with the reason, and "Send again" opens the same review.
	import { invalidateAll } from '$app/navigation';
	import { deserialize } from '$app/forms';
	import EmailPreview from '#lib/components/content/EmailPreview.svelte';
	import { Button, Field, Menu, Sheet, Switch } from '#lib/components/ui/index.js';
	import { expand } from '#lib/motion.js';
	import { usePageKeys } from '#lib/page-keys.svelte.js';
	import { toast } from '#lib/toast.svelte.js';
	import {
		GROUP_WORDS,
		OFF_WORDS,
		RECIPIENT_GROUPS,
		peopleWords,
		sentWords,
		type OrderMail,
		type OrderReview,
		type ReviewPerson
	} from '#lib/order-send.js';
	import type { EditorService } from '#lib/service-order-edit.js';

	let {
		service,
		date,
		mail,
		hasItems,
		changed,
		flush
	}: {
		service: EditorService;
		date: string;
		mail: OrderMail;
		/** The order has at least one item. */
		hasItems: boolean;
		/** The order on screen differs from what was last sent. */
		changed: boolean;
		/** Saves anything still waiting first; false when it could not. */
		flush: () => Promise<boolean>;
	} = $props();

	const send = $derived(service.send);
	let open = $state(false);
	let loading = $state(false);
	let sending = $state(false);
	let cancelling = $state(false);
	let review = $state<OrderReview | null>(null);
	let note = $state('');
	/** Keys switched off for this send only. */
	let off = $state<Record<string, boolean>>({});
	let addKey = $state('');
	let problem = $state('');

	const url = (name: string) => `/my/schedule/${date}?/${name}`;

	async function post(name: string, fields: Record<string, string>) {
		const body = new FormData();
		body.set('date', date);
		body.set('serviceId', service.serviceId);
		body.set('service', service.service);
		for (const [k, v] of Object.entries(fields)) body.set(k, v);
		const res = await fetch(url(name), {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		return deserialize(await res.text());
	}

	async function load(withNote = note) {
		loading = true;
		problem = '';
		try {
			const r = await post('orderReview', { note: withNote });
			if (r.type === 'success' && r.data?.review) review = r.data.review as OrderReview;
			else problem = 'The list did not load. Try again.';
		} finally {
			loading = false;
		}
	}

	async function start() {
		if (!(await flush())) return;
		off = {};
		addKey = '';
		open = true;
		await load();
	}

	const stopped = $derived(send?.state === 'stopped');
	const offered = $derived(!send || stopped || (changed && send.state === 'sent'));
	const pressWords = $derived(!send ? 'Send' : stopped ? 'Send again' : 'Send an update');
	// The same review as the button: the key sends nothing.
	usePageKeys(() =>
		offered && hasItems
			? [{ key: 'e', label: `${pressWords}: look at who gets the order`, run: start }]
			: []
	);

	const reachable = $derived(review ? review.people.filter((p) => p.reachable) : []);
	const chosen = $derived(reachable.filter((p) => !off[p.key]));
	const noAddress = $derived(review ? review.people.filter((p) => !p.reachable) : []);
	const groups = $derived(
		RECIPIENT_GROUPS.map((g) => ({
			group: g,
			people: reachable.filter((p) => p.group === g)
		})).filter((g) => g.people.length)
	);
	const count = $derived(chosen.length);
	const canSend = $derived(!!review && review.on && count > 0 && !loading);
	const sendWords = $derived(
		changed ? `Send the update to ${peopleWords(count)}` : `Send to ${peopleWords(count)}`
	);

	async function person(key: string, mode: 'always' | 'never' | '') {
		loading = true;
		try {
			const r = await post('orderPerson', { person: key, mode });
			if (r.type === 'success') {
				if (r.data?.review) review = r.data.review as OrderReview;
				toast.show({ message: String(r.data?.message ?? 'Done.'), tone: 'ok' });
				addKey = '';
			} else
				toast.show({
					message: String((r.type === 'failure' && r.data?.message) || 'That did not work.'),
					tone: 'error'
				});
		} finally {
			loading = false;
		}
	}

	async function go() {
		if (!review || sending) return;
		sending = true;
		try {
			const r = await post('orderSend', {
				version: String(review.version),
				people: JSON.stringify(chosen.map((p) => p.key)),
				count: String(count),
				note
			});
			if (r.type === 'success') {
				toast.show({ message: String(r.data?.message ?? 'Sending.'), tone: 'ok' });
				open = false;
				note = '';
				await invalidateAll();
			} else {
				if (r.type === 'failure' && r.data?.review) review = r.data.review as OrderReview;
				problem = String((r.type === 'failure' && r.data?.message) || 'That did not work.');
			}
		} finally {
			sending = false;
		}
	}

	async function cancel() {
		if (!send) return;
		cancelling = true;
		try {
			const r = await post('orderSendCancel', { id: send.id });
			toast.show({
				message: String(
					r.type === 'success' || r.type === 'failure' ? (r.data?.message ?? '') : ''
				),
				tone: r.type === 'success' ? 'ok' : 'error'
			});
			await invalidateAll();
		} finally {
			cancelling = false;
		}
	}

	const knownOptions = $derived([
		{ value: '', label: 'Choose someone' },
		...(review?.known ?? []).map((k) => ({ value: k.key, label: k.name }))
	]);

	const stateWords = $derived(
		!send
			? ''
			: send.state === 'waiting'
				? `Going to ${peopleWords(send.recipients)} in the next few minutes.`
				: send.state === 'sending'
					? `Going out to ${peopleWords(send.recipients)} now.`
					: send.state === 'stopped'
						? `Not sent: ${send.reason ?? 'it could not go out'}.`
						: `Sent ${sentWords(send.at)} to ${peopleWords(send.recipients)}.`
	);
	const menuFor = (p: ReviewPerson) => [
		...(p.group === 'added'
			? [{ label: 'Back to the usual list', onselect: () => person(p.key, '') }]
			: [{ label: 'Always include', onselect: () => person(p.key, 'always') }]),
		{ label: 'Never include', onselect: () => person(p.key, 'never') }
	];
</script>

<div class="send">
	{#if send}
		<p class="state" class:changed aria-live="polite">
			{#if send.test}<span class="tag">Test</span>{/if}
			{stateWords}
			{#if changed && !stopped}Changed since it was sent.{/if}
		</p>
		{#if send.state === 'waiting'}
			<Button variant="quiet" size="sm" busy={cancelling} busyLabel="Cancelling" onclick={cancel}>
				Cancel
			</Button>
		{/if}
	{/if}
	{#if offered}
		<Button icon="mail" disabled={!hasItems} onclick={start}>{pressWords}</Button>
	{/if}
</div>

<Sheet
	bind:open
	title={review && review.on ? sendWords : 'Send the order'}
	subtitle={service.title}
	size="tall"
>
	{#if loading && !review}
		<p class="muted">Working out who gets it.</p>
	{:else if review}
		{#if !review.on}
			<p class="notice warn" role="status">{OFF_WORDS[review.off ?? 'sender']}</p>
		{:else if review.test}
			<p class="notice test" role="status">
				<strong>Test mode: this goes only to the test address.</strong> Each of the {count} emails goes
				to the test address and none to the people below.
			</p>
		{/if}
		{#if review.on && review.left < count}
			<p class="notice warn" role="status">
				Only {review.left} emails are left today. The rest go tomorrow morning.
			</p>
		{/if}
		{#if problem}<p class="notice bad" role="alert">{problem}</p>{/if}

		<h3 class="h">Who gets it <span class="n">{count}</span></h3>
		{#each groups as g (g.group)}
			<section class="group" aria-label={GROUP_WORDS[g.group]}>
				<h4 class="g">{GROUP_WORDS[g.group]} <span class="n">{g.people.length}</span></h4>
				<ul class="people">
					{#each g.people as p (p.key)}
						<li class="person" class:off={off[p.key]}>
							<span class="name">
								{p.name}
								{#if p.guardian}<span class="via">Goes to their parent or guardian</span>{/if}
							</span>
							<Switch
								box
								name="send-{p.key}"
								checked={!off[p.key]}
								label="Send to {p.name}"
								onchange={(v: boolean) => (off = { ...off, [p.key]: !v })}
							/>
							<Menu icon="more" label="More for {p.name}" items={menuFor(p)} />
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<p class="muted">Nobody is on the list yet. Add someone below.</p>
		{/each}
		{#if noAddress.length}
			<p class="muted small">
				No email on file, so not counted: {noAddress.map((p) => p.name).join(', ')}.
			</p>
		{/if}

		<div class="add">
			<Field
				label="Add someone"
				id="send-add-{service.key}"
				type="select"
				options={knownOptions}
				bind:value={addKey}
				hint="People the hub already knows. Someone new is added on Roster or Teams first."
			/>
			<Button
				variant="secondary"
				disabled={!addKey || loading}
				onclick={() => person(addKey, 'always')}
			>
				Always include
			</Button>
		</div>
		{#if review.never.length}
			<details class="never">
				<summary>Left out of every order ({review.never.length})</summary>
				<ul class="people" transition:expand>
					{#each review.never as p (p.key)}
						<li class="person">
							<span class="name">{p.name}</span>
							<Button variant="quiet" size="sm" onclick={() => person(p.key, '')}>
								Include again
							</Button>
						</li>
					{/each}
				</ul>
			</details>
		{/if}

		<Field
			label="A line from you"
			id="send-note-{service.key}"
			type="textarea"
			max={300}
			optional
			bind:value={note}
			hint="Shown above the order. One line, no lyrics."
			onblur={() => load(note)}
		/>

		<h3 class="h">What it looks like</h3>
		<!-- A block of its own: straight in the sheet's flex column the frame would shrink. -->
		<div class="preview">
			<EmailPreview
				subject={review.preview.subject}
				preheader={review.preview.preheader}
				html={review.preview.html}
				frameTitle="The order email, {service.title}"
				dim={loading}
			/>
		</div>
	{/if}
	{#snippet footer()}
		<Button variant="quiet" onclick={() => (open = false)}>Not now</Button>
		{#if review?.on}
			<Button icon="mail" busy={sending} busyLabel="Sending" disabled={!canSend} onclick={go}>
				{sendWords}
			</Button>
		{/if}
	{/snippet}
</Sheet>

<style>
	.preview {
		flex: none;
	}
	/* Its line and button sit in the editor's own row of actions: the line first, a row of its
	   own on a phone, so the buttons never squeeze into a column of words. */
	.send {
		display: contents;
	}
	.state {
		order: -1;
		flex: 1 1 100%;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (min-width: 640px) {
		.state {
			flex: 0 1 auto;
		}
	}
	.via {
		display: block;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.state.changed {
		color: var(--ink);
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
		margin: 0 0 var(--s-3);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		font-size: var(--t-sm);
	}
	.notice.test,
	.notice.warn {
		background: var(--warnbg);
		color: var(--ink);
	}
	.notice.bad {
		background: var(--badbg);
		color: var(--badink);
	}
	.muted {
		color: var(--ink2);
	}
	.small {
		font-size: var(--t-sm);
	}
	.h {
		margin: var(--s-4) 0 var(--s-2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink2);
	}
	.g {
		margin: var(--s-3) 0 var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.n {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.people {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.person {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--row-list);
		border-bottom: 1px solid var(--ln);
	}
	.person .name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.person.off .name {
		color: var(--ink3);
		text-decoration: line-through;
	}
	.add {
		display: grid;
		gap: var(--s-2);
		align-items: end;
		margin: var(--s-4) 0;
	}
	@media (min-width: 640px) {
		.add {
			grid-template-columns: minmax(0, 1fr) auto;
		}
	}
	.never {
		margin: 0 0 var(--s-4);
	}
	.never summary {
		min-height: var(--tap);
		display: flex;
		align-items: center;
		cursor: pointer;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
