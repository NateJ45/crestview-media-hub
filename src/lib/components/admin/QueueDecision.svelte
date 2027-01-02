<script lang="ts" module>
	export interface QueueEnquiry {
		id: string;
		name: string;
		contact: string;
		job: string;
		/** The same in parts, and whose list they are on, for the note a reply starts with. */
		asked?: { jobs: string; sunday: string };
		team?: 'av' | 'creative';
		when: string;
		emailed: string | null;
		/** "Anything you'd like to ask?", as typed; null when they left it empty. */
		question?: string | null;
	}
	/** An open chat report (team chat step 4): leaders with chat.moderate only. */
	export interface QueueChatReport {
		id: string;
		roomTitle: string;
		place: string;
		words: string;
		state: 'shown' | 'down' | 'hidden';
		reason: string;
		from: string;
		at: string;
		/** '' for a direct message: leaders cannot open those, only read the report here. */
		href: string;
		/** A direct message only: the writer's first name and up to 3 messages before it. */
		writer?: string;
		before?: { who: string; words: string; at: string }[];
	}
	export interface QueueFault {
		id: string;
		title: string;
		what: string;
		from: string;
		at: string;
	}
</script>

<script lang="ts">
	// One Needs you row, decided in place: the body of the sheet on a phone and of the pane on a
	// desktop (DESIGN.md "Filling a gap, Needs you and the long lists"). `item.decide` picks the
	// decision: a gap (GapCover: offers, who could cover, Ask and Put in), a swap (SwapDecision),
	// a fault that is stopping someone (FaultState: the Faults page's action), a chat report (Hide
	// the message, Keep it, Open the room: team chat step 4) or a new sign-up (Reply, which opens
	// the leader's own mail, then "I sent it", with Undo). Anything else says what it is and where it is settled. The foot
	// buttons are handed up through `actions`, first one the main one, so the sheet's footer or
	// the pane's foot draws them; the forms they submit live here.
	import type { ActionResult } from '$app/forms';
	import { page } from '$app/state';
	import { busyEnhance, postAction, toastFor } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { agoWords, type QueueItem } from '#lib/admin-queue.js';
	import { contactHref } from '#lib/contact-link.js';
	import { replyLink, replyWords } from '#lib/signups.js';
	import { sinceWords } from '#lib/since.js';
	import { Skeleton, StatusChip, Streamed } from '#lib/components/ui/index.js';
	import type { Action } from '#lib/components/ui/action.js';
	import type { WeekGroup } from '#lib/server/admin-data.js';
	import type { AdminOffer } from '#lib/server/slot-offers.js';
	import type { AdminSwap } from '#lib/server/swaps.js';
	import FaultState from '../gear/FaultState.svelte';
	import SignupSent from './SignupSent.svelte';
	import SwapDecision from './SwapDecision.svelte';

	let {
		item,
		weeks = [],
		offers = [],
		swaps = [],
		faults = [],
		chatReports = [],
		enquiries = [],
		canEdit = false,
		canApprove = false,
		inTurn = false,
		now = 0,
		actions = $bindable([]),
		ondone
	}: {
		item: QueueItem;
		weeks?: WeekGroup[];
		offers?: AdminOffer[];
		swaps?: AdminSwap[];
		faults?: QueueFault[];
		chatReports?: QueueChatReport[];
		enquiries?: QueueEnquiry[];
		canEdit?: boolean;
		canApprove?: boolean;
		inTurn?: boolean;
		now?: number;
		actions?: Action[];
		/** Settled: the parent closes the sheet or moves on. */
		ondone?: () => void;
	} = $props();

	const uid = $props.id();
	const gap = $derived(
		item.decide === 'gap'
			? (weeks.flatMap((w) => w.slots).find((s) => `${s.id}:${s.slot}` === item.gap) ?? null)
			: null
	);
	const gapOffers = $derived(
		gap ? offers.filter((o) => o.serviceId === gap.id && o.slot === gap.slot) : []
	);
	const swap = $derived(
		item.decide === 'swap' ? (swaps.find((s) => s.id === item.ref) ?? null) : null
	);
	const fault = $derived(
		item.decide === 'fault' ? (faults.find((f) => f.id === item.ref) ?? null) : null
	);
	const report = $derived(
		item.decide === 'report' ? (chatReports.find((r) => r.id === item.ref) ?? null) : null
	);
	const enquiry = $derived(
		item.decide === 'enquiry' ? (enquiries.find((e) => e.id === item.ref) ?? null) : null
	);
	// The same tappable link as the sign-up's panel: mailto or tel, from the bare contact.
	const reach = $derived(enquiry ? contactHref(enquiry.contact) : null);
	// Reply opens the leader's own mail or messages with a note started; then the sheet asks if it went.
	const note = $derived(enquiry && { ...enquiry, jobs: enquiry.job, ...enquiry.asked });
	const me = $derived({
		name: String(page.data.rota || page.data.user?.name || '').split(' ')[0],
		team: enquiry?.team ?? 'av'
	});
	const reply = $derived(note ? replyLink(note, me) : null);
	let replied = $state('');
	let answerForm = $state<HTMLFormElement>();

	let busy = $state(false);
	let problem = $state('');
	let settling = $state<'hide' | 'keep' | null>(null);
	const settled = {
		busy: (b: boolean) => (busy = b),
		after: (result: ActionResult) => {
			settling = null;
			if (result.type !== 'success') {
				problem = toastFor(result)?.message ?? 'That did not go through. Please try again.';
				return;
			}
			problem = '';
			const words = (result.data as { message?: string } | undefined)?.message;
			ondone?.();
			if (words) toast.show({ message: words, tone: 'ok' });
		}
	};
	const answered = {
		busy: (b: boolean) => (busy = b),
		after: (result: ActionResult) => {
			if (result.type !== 'success') {
				problem = toastFor(result)?.message ?? 'That did not go through. Please try again.';
				return;
			}
			problem = '';
			const e = enquiry;
			ondone?.();
			if (!e) return;
			toast.show({
				message: `${e.name} has an answer.`,
				tone: 'ok',
				undo: () => postAction('?/enquiryBack', { id: e.id })
			});
		}
	};

	// The decisions with a component of their own set `actions` themselves.
	$effect(() => {
		if (gap || swap) return;
		if (fault) actions = [{ label: 'Open the fault list', href: '/my/gear/faults' }];
		else if (report)
			actions = [
				...(report.state === 'shown'
					? [
							{
								label: 'Hide the message',
								icon: 'minus-circle' as const,
								type: 'submit' as const,
								form: `${uid}-hide`,
								busy: busy && settling === 'hide'
							}
						]
					: []),
				{
					label: report.state === 'shown' ? 'Keep it' : 'Close the report',
					icon: 'check',
					type: 'submit',
					form: `${uid}-keep`,
					busy: busy && settling === 'keep'
				},
				...(report.href ? [{ label: 'Open the room', href: report.href }] : [])
			];
		else if (enquiry)
			actions = [
				...(reply
					? [
							{
								label: reply.by === 'email' ? 'Reply' : 'Text',
								icon: reply.by === 'email' ? ('mail' as const) : ('chat' as const),
								href: reply.href,
								onclick: () => (replied = enquiry.id)
							}
						]
					: []),
				{
					label: 'They have an answer',
					icon: 'check',
					type: 'submit',
					form: `${uid}-answered`,
					busy
				},
				{ label: 'Open Sign-ups', href: `/admin/enquiries?open=${enquiry.id}` }
			];
		else if (item.decide === 'learn' && item.ref)
			actions = [
				{ label: 'Approve', icon: 'check', type: 'submit', form: `${uid}-approve`, busy },
				{
					label: 'Not this time',
					icon: 'minus-circle',
					type: 'submit',
					form: `${uid}-decline`,
					busy
				}
			];
		else actions = [{ label: OPENS[item.key] ?? 'Go to it', href: item.href }];
	});
	/** A row settled on its own page: the button names the page (a verb and the thing). */
	const OPENS: Partial<Record<QueueItem['key'], string>> = {
		order: 'Open the order of worship',
		prep: 'Open Sunday prep',
		open: 'See the open jobs',
		safeguarding: 'Open training dates',
		mail: 'Open their page',
		upkeep: 'Open gear upkeep',
		requests: 'Open media requests',
		clips: 'Open sermon clips',
		shoots: 'Open the shoot board',
		youth: 'Open the Youth board',
		'youth-ended': 'Open the Youth board',
		feedback: 'Open feedback',
		licences: 'Open licences',
		children: 'Open linked children',
		signoffs: 'Open sign-offs',
		milestones: 'Open People',
		misses: 'See the searches',
		gaps: 'See the guide gaps',
		sync: 'Open rota setup',
		events: 'Open events',
		enquiries: 'Open Sign-ups',
		faults: 'Open the fault list',
		chat: 'Open chat oversight'
	};
	// Fetched when a gap is opened: it is the heaviest decision, and Worship home, which draws this
	// list too, never has a gap. The browser keeps it, so the second gap has it at once.
	const cover = $derived(gap ? import('./GapCover.svelte') : null);
</script>

{#if gap}
	{#key item.id}
		<Streamed value={cover} words="Who could cover did not load." label="Finding who could cover">
			{#snippet outline()}
				<Skeleton variant="words" delay={0} label="Finding who could cover" />
			{/snippet}
			{#snippet children(part)}
				<part.default
					{gap}
					{canEdit}
					{inTurn}
					{now}
					offers={gapOffers}
					showJob={false}
					lead
					sheet
					bind:actions
					ondone={(what) => what !== 'changed' && ondone?.()}
				/>
			{/snippet}
		</Streamed>
	{/key}
{:else if swap}
	{#key item.id}
		<SwapDecision {swap} {canApprove} {now} bind:actions {ondone} />
	{/key}
{:else if fault}
	<div class="body">
		<p class="words">{fault.what}</p>
		<p class="sub">
			{fault.from ? `From ${fault.from}` : 'Reported'}{fault.at
				? `, ${agoWords(fault.at, now)}`
				: ''}. It is stopping someone.
		</p>
		{#key fault.id}
			<FaultState id={fault.id} state="new" />
		{/key}
		<p class="sub">Marking it Fixed tells the person who reported it, in the hub only.</p>
	</div>
{:else if report}
	<div class="body">
		{#if report.before?.length}
			<div class="before" aria-label="The messages just before it">
				{#each report.before as b, i (i)}
					<p><strong>{b.who}</strong> {b.words}</p>
				{/each}
			</div>
		{/if}
		<figure class="quote">
			<figcaption>
				{report.roomTitle}{report.writer ? `, from ${report.writer}` : ''}
			</figcaption>
			<blockquote>{report.words}</blockquote>
		</figure>
		{#if !report.href}
			<p class="sub">
				A private message. Leaders see only this message and the few before it, here.
			</p>
		{/if}
		<dl>
			<div>
				<dt>Reported by</dt>
				<dd>{report.from}{report.at ? `, ${agoWords(report.at, now)}` : ''}</dd>
			</div>
			<div>
				<dt>Reason</dt>
				<dd class="q">{report.reason || 'None given'}</dd>
			</div>
			{#if report.state !== 'shown'}
				<div>
					<dt>Now</dt>
					<dd>{report.state === 'hidden' ? 'Hidden by a leader' : 'Taken down by the writer'}</dd>
				</div>
			{/if}
		</dl>
		<p class="sub">
			Only leaders see who reported it. Hiding keeps the words for leaders; nobody is told and
			nothing is deleted.
		</p>
		{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
		<form
			id="{uid}-hide"
			method="POST"
			action="?/chatReport"
			use:busyEnhance={settled}
			onsubmit={() => (settling = 'hide')}
		>
			<input type="hidden" name="id" value={report.id} />
			<input type="hidden" name="decision" value="hide" />
		</form>
		<form
			id="{uid}-keep"
			method="POST"
			action="?/chatReport"
			use:busyEnhance={settled}
			onsubmit={() => (settling = 'keep')}
		>
			<input type="hidden" name="id" value={report.id} />
			<input type="hidden" name="decision" value="keep" />
		</form>
	</div>
{:else if enquiry}
	<div class="body">
		<dl>
			<div>
				<dt>Signed up for</dt>
				<dd>{enquiry.job}</dd>
			</div>
			<div>
				<dt>Reach them</dt>
				<dd>
					{#if reach}<a href={reach}>{enquiry.contact}</a>{:else}{enquiry.contact}{/if}
				</dd>
			</div>
			{#if enquiry.question}
				<div>
					<dt>They asked</dt>
					<dd class="q">{enquiry.question}</dd>
				</div>
			{/if}
			{#if enquiry.when}
				<div>
					<dt>Waiting</dt>
					<dd>{sinceWords(enquiry.when, now || undefined)}</dd>
				</div>
			{/if}
		</dl>
		{#if enquiry.emailed === 'sent'}
			<p><StatusChip label="Leaders emailed" tone="ok" icon="check" /></p>
		{:else if enquiry.emailed === 'failed'}
			<p><StatusChip label="Email not sent" tone="warn" icon="alert" /></p>
		{/if}
		<p class="sub">
			Once you have written to them, say so here. Then the other leaders know, and nobody writes
			twice.
		</p>
		{#if reply && note && replied === enquiry.id}
			<SignupSent
				first={enquiry.name.split(' ')[0]}
				by={reply.by}
				contact={enquiry.contact}
				note={replyWords(note, me)}
				onsent={() => answerForm?.requestSubmit()}
				onnot={() => (replied = '')}
			/>
		{/if}
		{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
		<form
			id="{uid}-answered"
			method="POST"
			action="?/enquiryDone"
			bind:this={answerForm}
			use:busyEnhance={answered}
		>
			<input type="hidden" name="id" value={enquiry.id} />
		</form>
	</div>
{:else if item.decide === 'learn' && item.ref}
	<div class="body">
		<p class="words">{item.detail}</p>
		<p class="sub">
			Approve puts them down as learning that day. Nobody is emailed; their Academy page shows your
			answer.
		</p>
		{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
		<form id="{uid}-approve" method="POST" action="?/approveLearn" use:busyEnhance={settled}>
			<input type="hidden" name="learn" value={item.ref} />
		</form>
		<form id="{uid}-decline" method="POST" action="?/declineLearn" use:busyEnhance={settled}>
			<input type="hidden" name="learn" value={item.ref} />
		</form>
	</div>
{:else}
	<div class="body">
		<p class="words">{item.detail}</p>
		{#if item.decide}
			<p class="sub">This one has been settled since the list was drawn.</p>
		{/if}
	</div>
{/if}

<style>
	.body {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	p {
		margin: 0;
	}
	/* Their question, as typed: line breaks kept. */
	.q {
		white-space: pre-line;
	}
	.sub {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	dl {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		margin: 0;
	}
	dt {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	/* With room, a record: labels in one column, answers in the next, a hairline between rows. */
	@media (min-width: 640px) {
		dl {
			gap: 0;
		}
		dl > div {
			display: grid;
			grid-template-columns: 9rem minmax(0, 1fr); /* raw-ok: the label column */
			align-items: baseline;
			gap: var(--s-3);
			padding: var(--s-2) 0;
			border-bottom: 1px solid var(--ln);
		}
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.problem {
		color: var(--warn);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	form {
		display: none;
	}
	.before {
		display: grid;
		gap: var(--s-1);
		padding-inline-start: var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.before p {
		margin: 0;
	}
	.before strong {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.quote {
		margin: 0;
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		border-inline-start: var(--ring-w-3) solid var(--ln2);
	}
	.quote figcaption {
		font-size: var(--t-sm);
		color: var(--ink3);
		margin-block-end: var(--s-1);
	}
	.quote blockquote {
		margin: 0;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
</style>
