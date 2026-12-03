<script lang="ts">
	// Rota setup: the Sheet's Setup tab: service times (before and after the swap), the next swap
	// date, who the coordinators are and any special services, as tables. Coordinators (setup.edit)
	// change the service names and times and the swap date, and add a special service, with Save
	// buttons (nothing writes on a keystroke). Who the coordinators are stays in the Sheet: it
	// decides who may sign in and who gets the coordinator emails. The hub's own switches are on
	// the Switches tab (/admin/switches).
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { Button, Card, DataTable, EmptyState, Field, Hidden } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { splitCoordinators } from '#lib/coordinators.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { SETUP_KEYS } from '#lib/roster-edit.js';
	import type { SetupKey } from '#lib/rota-types.js';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const flash = $derived(
		form as { ok?: boolean; message?: string; field?: string; current?: string } | null
	);

	// What the Sheet holds, as the form's fields.
	const base = $derived<Record<SetupKey, string>>({
		service1Name: data.setup?.services[0]?.name ?? '',
		service1Before: data.setup?.services[0]?.before ?? '',
		service1After: data.setup?.services[0]?.after ?? '',
		service2Name: data.setup?.services[1]?.name ?? '',
		service2Before: data.setup?.services[1]?.before ?? '',
		service2After: data.setup?.services[1]?.after ?? '',
		swapDate: data.setup?.swapDate ?? ''
	});
	// Start from the Sheet's copy: bind:value on an undefined field throws (props_invalid_value).
	let vals = $state<Record<SetupKey, string>>(untrack(() => ({ ...base })));
	// Sent back as `expected`: a change made in the Sheet meanwhile is refused, never overwritten.
	let was = $state<Record<SetupKey, string>>(untrack(() => ({ ...base })));
	// Follow the Sheet's copy only while nothing here is being edited.
	$effect(() => {
		const latest = base;
		untrack(() => {
			const dirty = SETUP_KEYS.some((k) => vals[k] !== undefined && vals[k] !== was[k]);
			if (!dirty) {
				vals = { ...latest };
				was = { ...latest };
			}
		});
	});
	let busy = $state(false);
	let problem = $state<{ field?: string; message: string } | null>(null);
	const err = (k: SetupKey) => (problem?.field === k ? problem.message : null);
	const names = $derived(data.setup?.services.map((s) => s.name) ?? []);

	let sBusy = $state(false);
	let sDate = $state('');
	let sName = $state('');
	let sTimes = $state('');
	let sService = $state('0');
	let sProblem = $state<{ field?: string; message: string } | null>(null);
	const sErr = (f: string) => (sProblem?.field === f ? sProblem.message : null);

	const coordinators = $derived(
		splitCoordinators(data.setup?.coordinators).map((name) => ({ name }))
	);

	type Svc = { name: string; before: string; after: string };
	type Special = { service: string; when: string; times: string };
	const svcCols: Column<Svc>[] = [
		{ key: 'name', label: 'Service' },
		{ key: 'before', label: 'Before the swap' },
		{ key: 'after', label: 'After the swap' }
	];
	const spCols: Column<Special>[] = [
		{ key: 'service', label: 'Service' },
		{ key: 'when', label: 'When' },
		{ key: 'times', label: 'Times' }
	];
	const whoCols: Column<{ name: string }>[] = [{ key: 'name', label: 'Name', type: 'person' }];
</script>

<ContentHeader
	status={data.canEdit
		? 'Service times and the swap date can be changed here. The coordinators are changed in the Setup tab of the Sheet.'
		: 'Read only. Change these in the Setup tab of the Sheet.'}
/>

{#if flash?.ok && flash.message}
	<Notice>{flash.message} The page catches up with the Sheet in a few seconds.</Notice>
{/if}

{#if !data.setup}
	<Card>
		<EmptyState title="No rota copy yet" icon="clock">
			It appears here after the first sync from the Sheet.
		</EmptyState>
	</Card>
{:else}
	{#if data.canEdit}
		<div class="dash">
			<Card class="s-6 m-12" sem="services" title="Change services and swap date" level={3}>
				<form
					method="POST"
					action="?/setup"
					class="stack"
					use:enhance={() => {
						busy = true;
						problem = null;
						return async ({ update, result }) => {
							await update({ reset: false });
							if (result.type === 'success') was = { ...vals };
							if (result.type === 'failure') {
								const d = result.data as { field?: string; message?: string; current?: string };
								problem = { field: d.field, message: d.message ?? 'Could not save.' };
								// "Save again to replace theirs": the next save expects what the Sheet holds now.
								if (d.field && d.current !== undefined) was[d.field as SetupKey] = d.current;
							}
							busy = false;
						};
					}}
				>
					<Hidden
						fields={Object.fromEntries(SETUP_KEYS.map((k) => ['expected_' + k, was[k] ?? '']))}
					/>
					{#if problem && !problem.field}<Notice bad>{problem.message}</Notice>{/if}
					<Field
						label="First service name"
						id="su-name1"
						name="service1Name"
						bind:value={vals.service1Name}
						error={err('service1Name')}
						hint="A name the Roster's Services column still uses cannot be changed until those people are changed."
					/>
					<div class="form-row">
						<Field
							label="Before the swap"
							id="su-b1"
							name="service1Before"
							bind:value={vals.service1Before}
							error={err('service1Before')}
							hint="Like 9:30 or 11:00 am"
						/>
						<Field
							label="After the swap"
							id="su-a1"
							name="service1After"
							bind:value={vals.service1After}
							error={err('service1After')}
						/>
					</div>
					<Field
						label="Second service name"
						id="su-name2"
						name="service2Name"
						bind:value={vals.service2Name}
						error={err('service2Name')}
					/>
					<div class="form-row">
						<Field
							label="Before the swap"
							id="su-b2"
							name="service2Before"
							bind:value={vals.service2Before}
							error={err('service2Before')}
						/>
						<Field
							label="After the swap"
							id="su-a2"
							name="service2After"
							bind:value={vals.service2After}
							error={err('service2After')}
						/>
					</div>
					<Field
						label="Swap date"
						id="su-swap"
						name="swapDate"
						type="date"
						bind:value={vals.swapDate}
						error={err('swapDate')}
						hint="Service times change from this Sunday."
					/>
					<div>
						<Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save changes'}</Button>
					</div>
				</form>
			</Card>

			<Card class="s-6 m-12" sem="specials" title="Add a special service" level={3}>
				<form
					method="POST"
					action="?/special"
					class="stack"
					use:enhance={() => {
						sBusy = true;
						sProblem = null;
						return async ({ update, result }) => {
							await update({ reset: false });
							if (result.type === 'success') sDate = sName = sTimes = '';
							if (result.type === 'failure') {
								const d = result.data as { field?: string; message?: string };
								sProblem = { field: d.field, message: d.message ?? 'Could not add it.' };
							}
							sBusy = false;
						};
					}}
				>
					{#if sProblem && !sProblem.field}<Notice bad>{sProblem.message}</Notice>{/if}
					<Field
						label="Day"
						id="sp-date"
						name="date"
						type="date"
						bind:value={sDate}
						error={sErr('date')}
					/>
					<Field
						label="Name"
						id="sp-name"
						name="name"
						bind:value={sName}
						error={sErr('name')}
						hint="Like: Christmas Eve"
					/>
					<Field
						label="Times"
						id="sp-times"
						name="times"
						optional
						bind:value={sTimes}
						hint="Like 7:00 pm, or 5:00 pm, 7:00 pm for two services. A Sunday needs one."
					/>
					<Field
						label="Whose jobs are open"
						id="sp-service"
						name="service"
						type="select"
						options={names.map((n, i) => ({ value: String(i), label: n }))}
						bind:value={sService}
					/>
					<div>
						<Button type="submit" disabled={sBusy}>
							{sBusy ? 'Adding...' : 'Add to the Schedule'}
						</Button>
					</div>
				</form>
			</Card>
		</div>
	{/if}
	<div class="dash">
		<Card
			tour="setup-services"
			class="s-6 m-12"
			sem="services"
			title="Services"
			level={3}
			pad="flush"
		>
			<DataTable
				sticky={false}
				columns={svcCols}
				rows={data.setup.services}
				rowKey={(s) => s.name}
				caption="Services"
			/>
		</Card>

		<Card tour="setup-swap" class="s-6 m-12" sem="swap-date" title="Next swap date" level={3}>
			{#if data.setup.swapDate}
				<p><strong>{fmtDay(data.setup.swapDate)}</strong></p>
				<p>Service times change from this Sunday.</p>
			{:else}
				<p>None set.</p>
			{/if}
		</Card>

		<Card
			class="s-6 m-12"
			sem="coordinators"
			tour="setup-coordinators"
			title="Coordinators"
			level={3}
			figure={coordinators.length}
		>
			<DataTable
				sticky={false}
				columns={whoCols}
				rows={coordinators}
				rowKey={(c) => c.name}
				caption="Coordinators"
			>
				{#snippet empty()}<p>None named in Setup.</p>{/snippet}
			</DataTable>
			<p>Only the people named here can change the Schedule from the hub.</p>
		</Card>

		<Card
			class="s-6 m-12"
			sem="specials"
			tour="setup-specials"
			title="Special services"
			level={3}
			figure={data.setup.specials.length}
			pad="flush"
		>
			<DataTable
				sticky={false}
				columns={spCols}
				rows={data.setup.specials}
				rowKey={(s) => `${s.service}${s.when}${s.times}`}
				caption="Special services"
			>
				{#snippet empty()}
					<EmptyState title="None listed" icon="calendar">
						Christmas Eve, Easter and the like go in the Setup tab.
					</EmptyState>
				{/snippet}
			</DataTable>
		</Card>
	</div>
{/if}
