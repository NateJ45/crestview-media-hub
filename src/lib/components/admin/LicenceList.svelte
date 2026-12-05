<script lang="ts">
	// The team's licences and subscriptions: a card each with what it covers, the renewal date in
	// words, who looks after it (a role) and the provider's public page. There are on purpose no
	// boxes for a price, an account number or a login, and the form says so. Archived licences
	// sit in their own view and can come back; nothing is deleted.
	import { enhance } from '$app/forms';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		Button,
		Card,
		EmptyState,
		Field,
		Segmented,
		Sheet,
		StatusChip
	} from '#lib/components/ui/index.js';
	import {
		LICENCE_EXAMPLES,
		LICENCE_LIMITS,
		dueLicences,
		renewalState,
		renewalWords,
		sortLicences,
		type Licence,
		type LicenceProblems
	} from '#lib/licensing.js';

	let {
		today,
		licences,
		archived,
		message = null
	}: {
		today: string;
		licences: Licence[];
		archived: Licence[];
		message?: string | null;
	} = $props();

	let view = $state('live');
	let open = $state(false);
	let editing = $state<Licence | null>(null);
	let saved = $state('');
	let name = $state('');
	let covers = $state('');
	let renewsOn = $state('');
	let keptBy = $state('');
	let link = $state('');
	let problems = $state<LicenceProblems>({});
	let busy = $state(false);

	const shown = $derived(view === 'live' ? sortLicences(licences) : sortLicences(archived));
	// Grouped by when it needs you, as a recurring-payments list is: due now, coming up, no date.
	const groups = $derived.by(() => {
		if (view !== 'live') return [{ key: 'archived', label: 'Archived', items: shown }];
		const by = (f: (s: ReturnType<typeof renewalState>) => boolean) =>
			shown.filter((l) => f(renewalState(l.renewsOn, today)));
		return [
			{ key: 'due', label: 'Due now', items: by((s) => s === 'soon' || s === 'lapsed') },
			{ key: 'later', label: 'Later', items: by((s) => s === 'later') },
			{ key: 'undated', label: 'No renewal date', items: by((s) => s === 'undated') }
		].filter((g) => g.items.length);
	});
	const due = $derived(dueLicences(licences, today));
	const status = $derived(
		due.length
			? `${licences.length} on the list, ${due.length} to look at now.`
			: `${licences.length} on the list, none due in the next 30 days.`
	);

	function edit(l: Licence | null) {
		editing = l;
		name = l?.name ?? '';
		covers = l?.covers ?? '';
		renewsOn = l?.renewsOn ?? '';
		keptBy = l?.keptBy ?? '';
		link = l?.link ?? '';
		problems = {};
		saved = '';
		open = true;
	}

	const day = (iso: string) =>
		new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
			day: 'numeric',
			month: 'short',
			year: 'numeric',
			timeZone: 'UTC'
		});
</script>

<ContentHeader {status}>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={() => edit(null)}>Add a licence</Button>
	{/snippet}
</ContentHeader>

{#if saved || message}<Notice>{saved || message}</Notice>{/if}

<div class="bar">
	<Segmented
		options={[
			{ value: 'live', label: 'In use' },
			{ value: 'archived', label: 'Archived' }
		]}
		bind:value={view}
		name="licence-view"
		legend="Which licences"
	/>
	<a class="songs" href="/admin/songs">Song log for CCLI</a>
</div>

{#if shown.length === 0}
	<Card>
		<EmptyState icon="clock" title={view === 'live' ? 'No licences yet' : 'Nothing is archived'}>
			{view === 'live'
				? `Add what the team pays for or relies on, such as ${LICENCE_EXAMPLES.slice(0, 4).join(', ').toLowerCase()}. Dates and who looks after each, never prices or logins.`
				: 'Archived licences are kept, never deleted.'}
		</EmptyState>
	</Card>
{:else}
	{#each groups as g (g.key)}
		<section class="group">
			<h2 class="grp">{g.label} <span class="n">{g.items.length}</span></h2>
			<ul class="grid">
				{#each g.items as l (l.id)}
					{@const state = renewalState(l.renewsOn, today)}
					<li>
						<Card as="article" label={l.name}>
							<div class="head">
								<span class="name">{l.name}</span>
								{#if view === 'live'}
									<StatusChip
										label={state === 'undated' ? 'No date set' : renewalWords(l.renewsOn, today)}
										tone={state === 'lapsed' || state === 'soon' ? 'warn' : 'neutral'}
									/>
								{/if}
							</div>
							{#if l.covers}<p class="covers">{l.covers}</p>{/if}
							<dl>
								{#if l.renewsOn}
									<div>
										<dt>Renews on</dt>
										<dd>{day(l.renewsOn)}</dd>
									</div>
								{/if}
								<div>
									<dt>Looked after by</dt>
									<dd>{l.keptBy || 'Nobody named yet'}</dd>
								</div>
							</dl>
							<div class="acts">
								{#if l.link}
									<a class="prov" href={l.link} target="_blank" rel="noopener noreferrer">
										Provider page (opens a new tab)
									</a>
								{/if}
								{#if view === 'live'}
									<Button
										type="button"
										size="sm"
										variant="secondary"
										icon="edit"
										onclick={() => edit(l)}
									>
										Edit
									</Button>
									<form method="post" action="?/archive" use:enhance>
										<input type="hidden" name="id" value={l.id} />
										<Button type="submit" size="sm" variant="quiet">Archive</Button>
									</form>
								{:else}
									<form method="post" action="?/unarchive" use:enhance>
										<input type="hidden" name="id" value={l.id} />
										<Button type="submit" size="sm" variant="secondary">Bring back</Button>
									</form>
								{/if}
							</div>
						</Card>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
{/if}

<Sheet bind:open title={editing ? `Edit ${editing.name}` : 'Add a licence'} side="right">
	<form
		method="post"
		action="?/save"
		novalidate
		use:enhance={() => {
			busy = true;
			return async ({ result, update }) => {
				busy = false;
				if (result.type === 'failure') {
					problems = (result.data?.problems ?? {}) as LicenceProblems;
					return;
				}
				await update({ reset: false });
				if (result.type === 'success') {
					open = false;
					saved = String(result.data?.message ?? 'Saved.');
				}
			};
		}}
	>
		<input type="hidden" name="id" value={editing?.id ?? ''} />
		<Field
			label="Name"
			id="lic-name"
			name="name"
			list="lic-examples"
			maxlength={LICENCE_LIMITS.name}
			placeholder="For example: CCLI streaming licence"
			error={problems.name}
			bind:value={name}
		/>
		<datalist id="lic-examples">
			{#each LICENCE_EXAMPLES as e (e)}<option value={e}></option>{/each}
		</datalist>
		<Field
			label="What does it cover?"
			id="lic-covers"
			name="covers"
			type="textarea"
			rows={3}
			maxlength={LICENCE_LIMITS.covers}
			error={problems.covers}
			bind:value={covers}
		/>
		<div class="two">
			<Field
				label="Renewal date"
				id="lic-renews"
				name="renewsOn"
				type="date"
				hint="Leave empty if it does not expire."
				error={problems.renewsOn}
				bind:value={renewsOn}
			/>
			<Field
				label="Looked after by"
				id="lic-kept"
				name="keptBy"
				maxlength={LICENCE_LIMITS.keptBy}
				hint="A role, such as Media head. Not a person."
				error={problems.keptBy}
				bind:value={keptBy}
			/>
		</div>
		<Field
			label="Provider page"
			id="lic-link"
			name="link"
			type="url"
			maxlength={LICENCE_LIMITS.link}
			placeholder="https://"
			hint="The provider's public page. Nothing after a question mark."
			error={problems.link}
			bind:value={link}
		/>
		<p class="never">
			Do not put prices, account numbers, logins or keys in the hub. They do not belong here, not
			even in the notes.
		</p>
		<Button type="submit" size="lg" full {busy}>{editing ? 'Save changes' : 'Add it'}</Button>
	</form>
</Sheet>

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.songs {
		font-size: var(--t-sm);
	}
	.group {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.grp {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.n {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
		gap: var(--gutter);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		min-width: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
		min-width: 0;
	}
	.name {
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.covers {
		margin: var(--s-2) 0 0;
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	dl {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		margin: var(--s-3) 0 0;
	}
	dl div {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	dd {
		margin: 0;
		font-size: var(--t-base);
		overflow-wrap: anywhere;
	}
	.prov {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h-sm);
		font-size: var(--t-sm);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-4);
	}
	form {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.acts form {
		flex-direction: row;
	}
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
		gap: var(--s-3);
	}
	.never {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
