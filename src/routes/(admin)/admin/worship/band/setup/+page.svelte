<script lang="ts">
	// The band desk's Setup (docs/DESIGN.md "Band desk"): positions, the usual band for each kind
	// of service and the usual call time. Changes reach a service opened from then on; services
	// already open keep their seats (an empty seat the template drops is put away, a held one stays).
	import { enhance } from '$app/forms';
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
	const rowOf = (kind: (typeof SERVICE_KINDS)[number], id: string) =>
		data.templates[kind].find((t) => t.positionId === id);
</script>

<AdminHeader />

{#if form?.message}
	<p class="adm-meta" role="status">{form.message}</p>
{/if}

<Card title="Positions" figure={String(data.positions.length)}>
	<ul class="ui-list">
		{#each data.positions as p, i (p.id)}
			<li class="band-row">
				<form method="POST" action="?/editPosition" use:enhance class="cluster">
					<Hidden fields={{ id: p.id }} />
					<Field id={`pn-${p.id}`} name="name" label="Name" hideLabel value={p.name} max={40} />
					<Field
						type="select"
						id={`pk-${p.id}`}
						name="kind"
						label="Kind"
						hideLabel
						value={p.kind}
						options={kinds}
					/>
					<Button type="submit" variant="secondary" size="sm">Save</Button>
				</form>
				<div class="cluster tight">
					<form method="POST" action="?/movePosition" use:enhance>
						<Hidden fields={{ id: p.id, dir: 'up' }} />
						<Button type="submit" variant="quiet" size="sm" disabled={i === 0}>Move up</Button>
					</form>
					<form method="POST" action="?/movePosition" use:enhance>
						<Hidden fields={{ id: p.id, dir: 'down' }} />
						<Button
							type="submit"
							variant="quiet"
							size="sm"
							disabled={i === data.positions.length - 1}
						>
							Move down
						</Button>
					</form>
					<form method="POST" action="?/archivePosition" use:enhance>
						<Hidden fields={{ id: p.id }} />
						<Button type="submit" variant="quiet" size="sm">Put away</Button>
					</form>
				</div>
			</li>
		{/each}
	</ul>
	<form method="POST" action="?/addPosition" use:enhance class="cluster">
		<Field id="np-name" name="name" label="New position" max={40} />
		<Field type="select" id="np-kind" name="kind" label="Kind" value="instrument" options={kinds} />
		<Button type="submit" variant="secondary">Add position</Button>
	</form>
</Card>

<AutoGrid>
	{#each SERVICE_KINDS as kind (kind)}
		<Card title={SERVICE_KIND_LABELS[kind]}>
			<form method="POST" action="?/template" use:enhance class="stack">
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
				<Button type="submit">Save seats</Button>
			</form>
			<form method="POST" action="?/defaults" use:enhance class="stack">
				<Hidden fields={{ kind }} />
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
				<Button type="submit" variant="secondary">Save usual times</Button>
			</form>
		</Card>
	{/each}
</AutoGrid>
