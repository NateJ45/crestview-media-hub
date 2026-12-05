<script lang="ts">
	// What we need for each Sunday: one card per Sunday (the next six), a row per thing with its
	// due time and a status the leader taps: Waiting, In or Not needed. Nothing is emailed or
	// pushed to the preacher; this is the leaders' own list. "Waiting" is neutral, never red.
	// With nothing on the list at all the page is ONE empty state (never the same empty card six
	// times); once anything is listed, a Sunday with nothing yet is one quiet line in its card.
	// "Add what we need" in the header opens the sheet for any coming Sunday.
	import { enhance } from '$app/forms';
	import { Button, Card, EmptyState, Field, Sheet } from '#lib/components/ui/index.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		NEED_STATUSES,
		dayWords,
		defaultDue,
		dueWords,
		needsAttention,
		type Need
	} from '#lib/prep.js';
	import type { PrepNeedsData } from '#lib/prep.js';

	let { data, form }: { data: PrepNeedsData; form?: { message?: string; added?: number } | null } =
		$props();

	const now = $derived(new Date(data.now));
	const waitingSoon = $derived(
		data.sundays.flatMap((s) => s.needs).filter((n) => needsAttention(n, now)).length
	);
	const total = $derived(data.sundays.reduce((a, s) => a + s.needs.length, 0));
	const status = $derived(
		total
			? `${total} things on the list, ${waitingSoon} waiting and due within a day. Nothing here emails anyone.`
			: 'Nothing on the list yet. Nothing here emails anyone.'
	);

	let open = $state(false);
	let busy = $state(false);
	let id = $state('');
	let sunday = $state('');
	let service = $state('');
	let what = $state('');
	let from = $state('');
	let dueDate = $state('');
	let dueTime = $state('17:00');
	const serviceChoices = $derived(data.sundays.find((x) => x.date === sunday)?.services ?? []);
	const sundayOptions = $derived(
		data.sundays.map((x) => ({ value: x.date, label: dayWords(x.date) }))
	);
	const next = $derived(data.sundays[0]);

	function openNew(date: string) {
		id = '';
		service = '';
		what = from = '';
		pickSunday(date);
		open = true;
	}
	/** A new need follows its Sunday: the usual due time, and no service that Sunday lacks. */
	function pickSunday(date: string) {
		sunday = date;
		[dueDate, dueTime] = defaultDue(date).split('T');
		if (!data.sundays.find((x) => x.date === date)?.services.includes(service)) service = '';
	}
	function openEdit(n: Need) {
		id = n.id;
		sunday = n.sunday;
		service = n.service;
		what = n.what;
		from = n.from;
		[dueDate, dueTime] = n.dueAt.split('T');
		open = true;
	}
	const dueAt = $derived(dueDate && dueTime ? `${dueDate}T${dueTime}` : '');
</script>

<ContentHeader {status}>
	{#snippet primary()}
		{#if next}
			<Button icon="plus" onclick={() => openNew(next.date)}>Add what we need</Button>
		{/if}
	{/snippet}
</ContentHeader>

<p class="links">
	<a href="/admin/prep/series">Sermon series</a>
	<a href="/admin/prep/loop">Announcement loop</a>
	<a href="/loop" target="_blank" rel="noopener">Open the loop player</a>
</p>

{#if form?.message && !open}<Notice bad>{form.message}</Notice>{/if}
{#if form && 'added' in form}
	<Notice>
		{form.added ? `Added ${form.added} to the list.` : 'The usual list was already there.'}
	</Notice>
{/if}

{#if !total}
	<EmptyState title="Nothing asked for yet" icon="list">
		List what each Sunday needs and when it is due: slides, scripture, a video, announcements.
		{#snippet action()}
			{#if next}
				<form method="POST" action="?/usual" use:enhance>
					<input type="hidden" name="sunday" value={next.date} />
					<Button type="submit" variant="secondary">
						Add the usual four for {dayWords(next.date)}
					</Button>
				</form>
			{/if}
		{/snippet}
	</EmptyState>
{:else}
	<div class="sundays">
		{#each data.sundays as s (s.date)}
			<Card title={dayWords(s.date)} figure={s.series} pad="md">
				{#if s.needs.length}
					<ul class="needs">
						{#each s.needs as n (n.id)}
							<li class="need" class:muted={n.status === 'not-needed'}>
								<div class="what">
									<strong>{n.what}</strong>
									<span class="meta">
										{n.from ? `From ${n.from}` : 'From anyone'}{n.service ? `, ${n.service}` : ''},
										due {dueWords(n.dueAt)}{#if needsAttention(n, now)}, due within a day{/if}
									</span>
								</div>
								<div class="seg" role="group" aria-label="Status of {n.what}">
									{#each NEED_STATUSES as st (st.key)}
										<form method="POST" action="?/status&id={n.id}&to={st.key}" use:enhance>
											<button
												type="submit"
												class="pick"
												aria-pressed={n.status === st.key}
												aria-label="{st.label}: {n.what}"
											>
												{st.label}
											</button>
										</form>
									{/each}
								</div>
								<div class="acts">
									<Button
										type="button"
										variant="secondary"
										size="sm"
										aria-label="Edit {n.what}"
										onclick={() => openEdit(n)}
									>
										Edit
									</Button>
									<form
										method="POST"
										action="?/archive&id={n.id}"
										use:enhance
										style="display: inline"
									>
										<Button type="submit" variant="quiet" size="sm" aria-label="Remove {n.what}">
											Remove
										</Button>
									</form>
								</div>
							</li>
						{/each}
					</ul>
				{:else}
					<EmptyState variant="line" title="Nothing asked for yet." />
				{/if}
				<div class="foot">
					<form method="POST" action="?/usual" use:enhance>
						<input type="hidden" name="sunday" value={s.date} />
						<Button type="submit" variant="secondary" size="sm">Add the usual four</Button>
					</form>
					<Button type="button" size="sm" icon="plus" onclick={() => openNew(s.date)}>
						Add one
					</Button>
				</div>
			</Card>
		{/each}
	</div>
{/if}

<Sheet bind:open title={id ? 'Edit what we need' : 'Add what we need'}>
	<form
		id="need-form"
		method="POST"
		action={id ? `?/save&id=${id}` : '?/save'}
		class="stack"
		use:enhance={() => {
			busy = true;
			return async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success') open = false;
				busy = false;
			};
		}}
	>
		{#if form?.message && open}<Notice bad>{form.message}</Notice>{/if}
		{#if id || sundayOptions.length < 2}
			<input type="hidden" name="sunday" value={sunday} />
		{:else}
			<Field
				label="Which Sunday"
				id="need-sunday"
				name="sunday"
				type="select"
				options={sundayOptions}
				bind:value={sunday}
				onchange={(e) => pickSunday(e.currentTarget.value)}
			/>
		{/if}
		<input type="hidden" name="dueAt" value={dueAt} />
		<Field
			label="What do you need?"
			id="need-what"
			name="what"
			bind:value={what}
			hint="Like: Sermon slides"
		/>
		<Field
			label="Who is it from?"
			id="need-from"
			name="from"
			bind:value={from}
			hint="A role or a first name, like Preacher or Sam. No emails or numbers."
		/>
		{#if serviceChoices.length > 1}
			<Field
				label="Which service"
				id="need-service"
				name="service"
				type="select"
				options={[
					{ value: '', label: 'Every service' },
					...serviceChoices.map((c) => ({ value: c, label: c }))
				]}
				bind:value={service}
			/>
		{:else}
			<input type="hidden" name="service" value={service} />
		{/if}
		<div class="form-row">
			<Field
				label="Due day"
				id="need-due-date"
				type="date"
				bind:value={dueDate}
				hint="Thursday by default"
			/>
			<Field label="Due time" id="need-due-time" type="time" bind:value={dueTime} />
		</div>
	</form>
	{#snippet footer()}
		<Button type="submit" form="need-form" disabled={busy}>{busy ? 'Saving...' : 'Save'}</Button>
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<style>
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		margin-block: var(--s-3);
		font-size: var(--t-sm);
	}
	.sundays {
		display: grid;
		gap: var(--gutter);
	}
	.needs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.need {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto;
		gap: var(--s-2) var(--s-4);
		align-items: center;
		min-height: var(--row-h, 44px);
		padding-block: var(--s-2);
		border-top: 1px solid var(--edge);
	}
	.need:first-child {
		border-top: 0;
	}
	.need.muted .what {
		opacity: 0.7;
	}
	.what {
		display: grid;
		min-width: 0;
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.seg {
		display: inline-flex;
		border: 1px solid var(--edge);
		border-radius: var(--r-sm);
		overflow: hidden;
	}
	.pick {
		min-height: var(--control-h, 40px);
		padding-inline: var(--s-3);
		font: inherit;
		font-size: var(--t-sm);
		background: var(--sf);
		color: var(--ink2);
		border: 0;
		border-left: 1px solid var(--edge);
		cursor: pointer;
	}
	.seg form:first-child .pick {
		border-left: 0;
	}
	.pick[aria-pressed='true'] {
		background: var(--skybg);
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.acts {
		display: inline-flex;
		gap: var(--s-1);
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-3);
	}
	@media (max-width: 639.98px) {
		.need {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
