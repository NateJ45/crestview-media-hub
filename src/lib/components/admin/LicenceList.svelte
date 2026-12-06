<script lang="ts">
	// The team's licences and subscriptions as one table from 720px (a compact row each on a
	// phone): what it covers, who looks after it (a role), the renewal date in calm words and the
	// provider's public page. Chips narrow it (All, then Renewing soon, No date and Archived while
	// each holds something). The header names the next one to renew. Adding and
	// editing open a Sheet. There are on purpose no boxes for a price, an account number or a
	// login, and the form says so. Archived licences sit under their own chip and can come back;
	// nothing is deleted.
	import { enhance } from '$app/forms';
	import { showFirstProblem } from '#lib/forms/first-problem.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		Button,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		Field,
		Sheet,
		StatusChip,
		Toolbar,
		type Column
	} from '#lib/components/ui/index.js';
	import { fitFrame } from '#lib/fit-frame.js';
	import { menuAction } from '#lib/forms/enhance.js';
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

	type Filter = 'all' | 'soon' | 'undated' | 'archived';
	let filter = $state<Filter>('all');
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

	const stateOf = (l: Licence) => renewalState(l.renewsOn, today);
	const soon = $derived(licences.filter((l) => ['soon', 'lapsed'].includes(stateOf(l))));
	const undated = $derived(licences.filter((l) => stateOf(l) === 'undated'));
	const shown = $derived(
		sortLicences(
			filter === 'archived'
				? archived
				: filter === 'soon'
					? soon
					: filter === 'undated'
						? undated
						: licences
		)
	);
	const due = $derived(dueLicences(licences, today));
	// With nothing to narrow by, the list has no filter row at all (never "All" on its own).
	const narrows = $derived(
		soon.length > 0 || undated.length > 0 || archived.length > 0 || filter !== 'all'
	);
	// The next one to renew, by name: the one fact a leader opens this page for.
	const nextUp = $derived(
		licences
			.filter((l) => l.renewsOn && l.renewsOn >= today)
			.sort((a, b) => a.renewsOn.localeCompare(b.renewsOn))[0]
	);
	const status = $derived(
		!licences.length
			? 'Nothing on the list yet.'
			: `${licences.length} on the list${due.length ? `, ${due.length} to look at now` : ''}.${
					nextUp ? ` Next to renew: ${nextUp.name}, ${day(nextUp.renewsOn)}.` : ''
				}`
	);

	const columns: Column<Licence>[] = [
		{ key: 'name', label: 'Licence', role: 'primary', minWidth: '10rem', sortable: true },
		{ key: 'covers', label: 'What it covers', role: 'secondary', minWidth: '12rem' },
		{ key: 'keptBy', label: 'Looked after by', role: 'detail', minWidth: '8rem' },
		{ key: 'renews', label: 'Renewal', type: 'custom', role: 'status', minWidth: '17rem' },
		{
			key: 'link',
			label: 'Provider page',
			type: 'custom',
			role: 'secondary',
			minWidth: '7rem',
			phoneHide: (l) => !l.link
		},
		{
			key: 'actions',
			label: 'Actions',
			type: 'actions',
			role: 'meta',
			minWidth: '6rem',
			phoneHide: () => filter !== 'archived'
		}
	];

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

	function day(iso: string): string {
		return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			year: 'numeric',
			timeZone: 'UTC'
		});
	}
</script>

<ContentHeader {status}>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={() => edit(null)}>Add a licence</Button>
	{/snippet}
</ContentHeader>

{#if saved || message}<Notice>{saved || message}</Notice>{/if}

{#snippet renewCell(l: Licence)}
	{@const state = stateOf(l)}
	{#if filter === 'archived'}
		<span class="muted">{l.renewsOn ? day(l.renewsOn) : ''}</span>
	{:else if state === 'undated'}
		<StatusChip label="No date set" />
	{:else}
		<span class="renew">
			<span class="date">{day(l.renewsOn)}</span>
			<StatusChip
				label={renewalWords(l.renewsOn, today)}
				tone={state === 'lapsed' || state === 'soon' ? 'warn' : 'neutral'}
			/>
		</span>
	{/if}
{/snippet}

{#snippet filters()}
	<Toolbar label="Filter licences">
		{#snippet start()}
			<ChipRow label="Which licences">
				<Chip
					label="All"
					count={licences.length}
					selected={filter === 'all'}
					onclick={() => (filter = 'all')}
				/>
				{#if soon.length || filter === 'soon'}
					<Chip
						label="Renewing soon"
						count={soon.length}
						selected={filter === 'soon'}
						onclick={() => (filter = 'soon')}
					/>
				{/if}
				{#if undated.length || filter === 'undated'}
					<Chip
						label="No date"
						count={undated.length}
						selected={filter === 'undated'}
						onclick={() => (filter = 'undated')}
					/>
				{/if}
				{#if archived.length || filter === 'archived'}
					<Chip
						label="Archived"
						count={archived.length}
						selected={filter === 'archived'}
						onclick={() => (filter = 'archived')}
					/>
				{/if}
			</ChipRow>
		{/snippet}
	</Toolbar>
{/snippet}

<DataTable
	{columns}
	rows={shown}
	rowKey={(l) => l.id}
	caption="Licences and subscriptions"
	onrowclick={filter === 'archived' ? undefined : edit}
	rowmenu={(l) => [
		[
			filter !== 'archived' && { label: 'Edit', icon: 'edit', onselect: () => edit(l) },
			filter === 'archived' && {
				label: 'Bring back',
				icon: 'history',
				onselect: () => menuAction('?/unarchive', { id: l.id })
			},
			!!l.link && {
				label: 'Provider page',
				icon: 'external',
				href: l.link,
				newTab: true
			}
		]
	]}
	toolbar={narrows ? filters : undefined}
	phoneFacts={3}
>
	{#snippet cell(l, col)}
		{#if col.key === 'renews'}
			{@render renewCell(l)}
		{:else if col.key === 'link'}
			{#if l.link}
				<a class="prov" href={l.link} target="_blank" rel="noopener noreferrer">
					Provider page<span class="visually-hidden"> (opens a new tab)</span>
				</a>
			{/if}
		{/if}
	{/snippet}
	{#snippet actions(l)}
		<span class="acts">
			{#if filter !== 'archived'}
				<Button
					type="button"
					size="sm"
					variant="secondary"
					icon="edit"
					aria-label="Edit {l.name}"
					onclick={() => edit(l)}
				>
					Edit
				</Button>
			{:else}
				<form method="post" action="?/unarchive" use:enhance>
					<input type="hidden" name="id" value={l.id} />
					<Button type="submit" size="sm" variant="secondary" aria-label="Bring back {l.name}">
						Bring back
					</Button>
				</form>
			{/if}
		</span>
	{/snippet}
	{#snippet empty()}
		<div class="fill" use:fitFrame>
			{#if filter === 'archived'}
				<EmptyState icon="clock" title="Nothing is archived" kind="done">
					Archived licences are kept, never deleted.
				</EmptyState>
			{:else if licences.length && filter !== 'all'}
				<EmptyState icon="clock" title="Nothing here" kind="nobody">
					{filter === 'soon'
						? 'Nothing renews in the next 30 days.'
						: 'Every licence has a renewal date.'}
				</EmptyState>
			{:else}
				<EmptyState icon="clock" title="No licences yet">
					Add what the team pays for or relies on, such as {LICENCE_EXAMPLES.slice(0, 4)
						.join(', ')
						.toLowerCase()}. Dates and who looks after each, never prices or logins.
					{#snippet action()}
						<Button type="button" icon="plus" onclick={() => edit(null)}>Add a licence</Button>
					{/snippet}
				</EmptyState>
			{/if}
		</div>
	{/snippet}
</DataTable>

<Sheet
	bind:open
	title={editing ? `Edit ${editing.name}` : 'Add a licence'}
	side="right"
	size="tall"
>
	<form
		method="post"
		action="?/save"
		novalidate
		use:enhance={() => {
			busy = true;
			return async ({ result, update, formElement }) => {
				busy = false;
				if (result.type === 'failure') {
					problems = (result.data?.problems ?? {}) as LicenceProblems;
					await showFirstProblem(formElement);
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
	{#if editing}
		<form
			method="post"
			action="?/archive"
			use:enhance={() =>
				async ({ update }) => {
					open = false;
					await update({ reset: false });
				}}
			class="archive"
		>
			<input type="hidden" name="id" value={editing.id} />
			<Button type="submit" variant="quiet">Archive this licence</Button>
		</form>
	{/if}
</Sheet>

<style>
	.muted {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.date {
		white-space: nowrap;
	}
	.renew {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	@media (min-width: 720px) {
		.renew {
			flex-wrap: nowrap;
		}
	}
	.prov {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h-sm);
		font-size: var(--t-sm);
	}
	.acts {
		display: inline-flex;
		flex-wrap: nowrap;
		align-items: center;
		gap: var(--s-2);
	}
	.fill {
		display: grid;
		place-content: center;
		padding: var(--s-6) var(--s-4);
	}
	@media (min-width: 1024px) {
		.fill {
			min-height: var(--fit-h, auto);
		}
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
	.archive {
		margin-top: var(--s-4);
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
