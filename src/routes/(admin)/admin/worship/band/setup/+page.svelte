<script lang="ts">
	// The band desk's Setup (docs/DESIGN.md "Band desk"): positions, the usual band for each kind
	// of service and the usual call time. Changes reach a service opened from then on; services
	// already open keep their seats (an empty seat the template drops is put away, a held one stays).
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import PositionList from '#lib/components/band/PositionList.svelte';
	import { afterAction } from '#lib/editor/after-action.js';
	import { AutoGrid, Button, Card, Field, Hidden } from '#lib/components/ui/index.js';
	import { SERVICE_KINDS, SERVICE_KIND_LABELS } from '#lib/band.js';
	import AdminHeader from '../../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const kinds = [
		{ value: 'lead', label: 'Worship leader' },
		{ value: 'voice', label: 'Voice' },
		{ value: 'instrument', label: 'Instrument' }
	];
	// Every form here comes back the same way: refresh the data, then a toast (a refusal stays inline).
	const submit: SubmitFunction =
		() =>
		async ({ result, update }) => {
			await afterAction({ result, update, refresh: () => invalidateAll() });
		};
	const rowOf = (kind: (typeof SERVICE_KINDS)[number], id: string) =>
		data.templates[kind].find((t) => t.positionId === id);
</script>

<AdminHeader />

{#if form?.message && page.status >= 400}
	<p class="adm-meta" role="status">{form.message}</p>
{/if}

<Card title="Positions" figure={String(data.positions.length)}>
	<p class="adm-meta">
		Drag a row by its grip, or use the arrows. Nothing is saved until you press Save.
	</p>
	<PositionList positions={data.positions} {kinds} />
	<form method="POST" action="?/addPosition" use:enhance={submit} class="cluster">
		<Field id="np-name" name="name" label="New position" max={40} />
		<Field type="select" id="np-kind" name="kind" label="Kind" value="instrument" options={kinds} />
		<Button type="submit" variant="secondary">Add position</Button>
	</form>
</Card>

<AutoGrid gap="var(--gutter)">
	{#each SERVICE_KINDS as kind (kind)}
		<Card title={SERVICE_KIND_LABELS[kind]}>
			<form method="POST" action="?/saveKind" use:enhance={submit} class="stack">
				<Hidden fields={{ kind }} />
				<p class="adm-meta">Seats for each position. Zero means none.</p>
				{#each data.positions as p (p.id)}
					{@const t = rowOf(kind, p.id)}
					<div class="cluster">
						<Field
							type="number"
							id={`n-${kind}-${p.id}`}
							name={`needed_${p.id}`}
							label={p.name}
							value={String(t?.needed ?? 0)}
							min="0"
							max="8"
						/>
						<Field
							type="checkbox"
							id={`o-${kind}-${p.id}`}
							name={`optional_${p.id}`}
							label="Optional"
							checked={t?.optional ?? false}
						/>
					</div>
				{/each}
				<Field
					id={`ct-${kind}`}
					name="callTime"
					label="Usual call time"
					value={data.defaults[kind].callTime}
					max={60}
					optional
				/>
				<Field
					type="textarea"
					id={`rh-${kind}`}
					name="rehearsal"
					label="Usual rehearsal"
					value={data.defaults[kind].rehearsal}
					rows={2}
					max={200}
					optional
				/>
				<Button type="submit">Save {SERVICE_KIND_LABELS[kind]}</Button>
			</form>
		</Card>
	{/each}
</AutoGrid>
