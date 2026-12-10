<script lang="ts">
	// The band desk's People (docs/DESIGN.md "Band desk"): one card per band member with what they
	// play or sing, how well, and their band answers; adding someone and taking someone off. One
	// Save per person. Emails are shown to the people who run the band only.
	import { enhance } from '$app/forms';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import { menuAction } from '#lib/forms/enhance.js';
	import {
		AutoGrid,
		Button,
		Card,
		EmptyState,
		Field,
		Hidden,
		Sheet
	} from '#lib/components/ui/index.js';
	import { SKILL_LEVELS, SKILL_LABELS } from '#lib/band.js';
	import AdminHeader from '../../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// "Add someone" opens one sheet with the three ways in (like the AV Roster); the band list leads.
	let adding = $state(false);
	const closeOnSave =
		() =>
		async ({ result, update }: { result: { type: string }; update: () => Promise<void> }) => {
			await update();
			if (result.type === 'success') adding = false;
		};

	const levels = [
		{ value: '', label: 'Does not play this' },
		...SKILL_LEVELS.map((l) => ({ value: l, label: SKILL_LABELS[l] }))
	];
	const maxes = [
		{ value: '', label: 'No limit' },
		...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => ({ value: n, label: n }))
	];
</script>

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">{data.members.length} on the band</span>
	{/snippet}
	{#snippet actions()}
		<Button type="button" icon="plus" onclick={() => (adding = true)}>Add someone</Button>
	{/snippet}
</AdminHeader>

{#if form?.message}
	<p class="adm-meta" role="status">{form.message}</p>
{/if}

{#if !data.members.length}
	<Card title="The band">
		<EmptyState title="Nobody is on the band yet" icon="user-plus">
			Press Add someone, then say what they play or sing.
		</EmptyState>
	</Card>
{:else}
	<AutoGrid>
		{#each data.members as m (m.rota)}
			<div
				use:contextMenu={() => ({
					label: m.guest ? m.label : m.rota,
					groups: [
						[
							{
								label: 'Take off the band',
								danger: true,
								onselect: () => menuAction('?/remove', { rota: m.rota })
							}
						]
					]
				})}
			>
				<Card
					title={m.guest ? m.label : m.rota}
					figure={m.onAv ? 'Also on the AV rota' : undefined}
				>
					<form method="POST" action="?/person" use:enhance class="stack">
						<Hidden fields={{ rota: m.rota }} />
						<p class="adm-meta">{m.full}{m.email ? `, ${m.email}` : ''}</p>
						{#each data.positions as p (p.id)}
							<Hidden fields={{ [`was_${p.id}`]: m.skills[p.id] ?? '' }} />
							<Field
								type="select"
								id={`lv-${m.rota}-${p.id}`}
								name={`level_${p.id}`}
								label={p.name}
								value={m.skills[p.id] ?? ''}
								options={levels}
							/>
						{/each}
						<Field
							type="select"
							id={`max-${m.rota}`}
							name="maxPerMonth"
							label="Most a month"
							value={m.maxPerMonth}
							options={maxes}
						/>
						<Field
							id={`svc-${m.rota}`}
							name="services"
							label="Services"
							value={m.services}
							max={30}
							optional
						/>
						<Field
							type="textarea"
							id={`note-${m.rota}`}
							name="note"
							label="Note"
							value={m.note}
							rows={2}
							max={200}
							optional
						/>
						<Button type="submit">Save</Button>
					</form>
					<form method="POST" action="?/remove" use:enhance>
						<Hidden fields={{ rota: m.rota }} />
						<Button type="submit" variant="quiet">Take off the band</Button>
					</form>
				</Card>
			</div>
		{/each}
	</AutoGrid>
{/if}

<Sheet bind:open={adding} title="Add someone to the band" width="narrow">
	<div class="stack">
		<Card elevation="flat" title="Add someone from the Roster">
			<form method="POST" action="?/add" use:enhance={closeOnSave} class="stack">
				<Field
					type="select"
					id="band-add"
					name="rota"
					label="Who"
					value=""
					options={[
						{ value: '', label: 'Pick a name' },
						...data.others.map((o) => ({ value: o, label: o }))
					]}
				/>
				<Button type="submit" variant="secondary">Add to the band</Button>
			</form>
		</Card>
		{#if data.guestPicks.length}
			<Card elevation="flat" title="Add someone who has signed in">
				<form method="POST" action="?/add" use:enhance={closeOnSave} class="stack">
					<Field
						type="select"
						id="band-add-guest"
						name="guest"
						label="Who"
						hint="Worship team people who are not on the Roster. They appear here once they have signed in."
						value=""
						options={[
							{ value: '', label: 'Pick a name' },
							...data.guestPicks.map((g) => ({ value: g.key, label: g.label }))
						]}
					/>
					<Button type="submit" variant="secondary">Add to the band</Button>
				</form>
			</Card>
		{/if}
		<Card elevation="flat" title="Add someone new">
			<form method="POST" action="?/invite" use:enhance={closeOnSave} class="stack">
				<Field id="band-name" name="name" label="Full name" max={80} />
				<Field
					type="email"
					id="band-email"
					name="email"
					label="Email"
					hint="They sign in with this address. They go on the Roster and the band, not the AV rota."
					max={200}
				/>
				<Button type="submit" variant="secondary">Add to the Roster and the band</Button>
			</form>
		</Card>
	</div>
</Sheet>
