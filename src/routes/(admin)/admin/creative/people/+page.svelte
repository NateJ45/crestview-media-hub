<script lang="ts">
	// The Creative desk's People (docs/DESIGN.md "Creative leaders' desk"): one card per person on
	// the Creative rota, edge to edge in a grid. Each card: their email (this team only), Photo and
	// Video marks, the next sign-off and what they can change here. Every save goes to the Sheet
	// with `expected`; the page shows the saved copy a few seconds later.
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import { menuAction } from '#lib/forms/enhance.js';
	import {
		AutoGrid,
		Button,
		Card,
		EmptyState,
		Field,
		Hidden,
		Sheet,
		SplitList,
		SplitRow,
		TrainingChip
	} from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtDay } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let addName = $state('');
	// The list leads; "Add someone" opens one sheet with both ways in (like the AV Roster and the
	// band's People). `?add=1` (the empty Rota health card's button) opens it on arrival.
	let adding = $state(page.url.searchParams.get('add') === '1');
	const closeOnSave =
		() =>
		async ({ result, update }: { result: { type: string }; update: () => Promise<void> }) => {
			await update();
			if (result.type === 'success') {
				adding = false;
				addName = '';
			}
		};

	const levelOf = (v: string): 'trained' | 'learning' | 'none' => {
		const t = v.trim().toLowerCase();
		return t === 'trained' ? 'trained' : t.startsWith('training') ? 'learning' : 'none';
	};
	/** The next mark up from where it is: Training, then Trained, then none. */
	const nextMark = (v: string) => {
		const l = levelOf(v);
		return l === 'none' ? 'Training' : l === 'learning' ? 'Trained' : null;
	};
	const opts = (list: string[]) => list.map((v) => ({ value: v, label: v }));
	const sundays = (p: (typeof data.people)[number]) =>
		[
			`${p.served} Sundays in the last year, ${p.ahead} ahead`,
			p.lastServed ? `last ${fmtDay(p.lastServed)}` : '',
			p.onAv ? 'also on the AV rota' : ''
		]
			.filter(Boolean)
			.join(', ');
</script>

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">{data.people.length} on the Creative rota</span>
	{/snippet}
	{#snippet actions()}
		{#if data.canRoster}
			<Button type="button" icon="plus" onclick={() => (adding = true)}>Add someone</Button>
		{/if}
	{/snippet}
</AdminHeader>

{#if form?.message}
	<p class="adm-meta" role="status">{form.message}</p>
{/if}

{#if data.answers.length}
	<!-- Check-in and training answers from Creative-only people, kept in the hub while it keeps
	     the Creative rota (the Sheet no longer takes them): creative-forms.ts. -->
	<div id="answers">
		<Card
			title="Answers sent in the hub"
			figure={`${data.answers.filter((a) => !a.seen).length} new`}
		>
			<ul class="ui-list">
				{#each data.answers as a (a.id)}
					<li class="stack">
						<div class="cluster">
							<strong>{a.person}</strong>
							<span class="adm-meta">
								{a.kind === 'training' ? 'What they can do' : 'Check-in'}, {fmtDay(
									a.at.slice(0, 10)
								)}{a.seen ? ', seen' : ''}
							</span>
						</div>
						<ul class="adm-meta">
							{#each a.lines as line, i (i)}<li>{line}</li>{/each}
						</ul>
						{#if !a.seen}
							<form method="POST" action="?/answerSeen" use:enhance>
								<Hidden fields={{ id: String(a.id) }} />
								<Button type="submit" size="sm" variant="quiet">Seen</Button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		</Card>
	</div>
{/if}

{#if data.people.length}
	<AutoGrid min="20rem" gap="var(--gutter)" pack>
		{#each data.people as p (p.rota)}
			<div
				id="person-{p.rota}"
				class="stack"
				use:contextMenu={() => {
					const marks = data.canEdit
						? p.marks.flatMap((m) => {
								const up = nextMark(m.level);
								return up && data.sheetJobs.includes(m.job)
									? [
											{
												label: `Mark ${m.label} ${up}`,
												icon: 'check' as const,
												onselect: () =>
													menuAction('?/mark', {
														name: p.rota,
														job: m.job,
														value: up,
														expected: m.level
													})
											}
										]
									: [];
							})
						: [];
					const off = data.canRoster
						? [
								{
									label: 'Take off the Creative rota',
									danger: true,
									onselect: () => menuAction('?/rota', { name: p.rota, on: 'no' })
								}
							]
						: [];
					return marks.length || off.length
						? { label: p.rota, groups: [marks, off].filter((g) => g.length) }
						: null;
				}}
			>
				<Card title={p.rota} figure={p.onAv ? 'Also on the AV rota' : undefined}>
					<div class="stack">
						<SplitList label="About {p.rota}">
							<SplitRow term="Email">{p.email || 'Not given'}</SplitRow>
							<SplitRow term="Sundays">{sundays(p)}</SplitRow>
							{#each p.marks as m (m.job)}
								{@const up = nextMark(m.level)}
								<SplitRow term={m.label} sub="{m.done} of {m.total} steps">
									<TrainingChip level={levelOf(m.level)} />
									{#snippet end()}
										{#if data.canEdit && up && data.sheetJobs.includes(m.job)}
											<form method="POST" action="?/mark" use:enhance>
												<Hidden
													fields={{ name: p.rota, job: m.job, value: up, expected: m.level }}
												/>
												<Button type="submit" size="sm" variant="quiet">Mark {up}</Button>
											</form>
										{/if}
									{/snippet}
								</SplitRow>
							{/each}
						</SplitList>
						{#each p.marks as m (m.job)}
							{#if data.canEdit && m.signOff}
								<form method="POST" action="?/signOff" use:enhance class="cluster">
									<Hidden fields={{ name: p.rota, job: m.job, step: m.signOff.stepId }} />
									<Field
										type="date"
										id="so-{p.rota}-{m.job}"
										label="Sign off: {m.signOff.title}"
										name="sunday"
										value={data.signOffSunday}
									/>
									<Button type="submit" size="sm" variant="secondary">Sign off</Button>
								</form>
							{/if}
						{/each}

						{#if data.canRoster}
							{#if !p.onAv}
								<form method="POST" action="?/wishes" use:enhance class="cluster">
									<Hidden
										fields={{
											name: p.rota,
											expected_services: p.services,
											expected_maxPerMonth: p.maxPerMonth
										}}
									/>
									<Field
										type="select"
										id="svc-{p.rota}"
										label="Services"
										name="services"
										value={p.services}
										options={opts(
											data.choices.services.includes(p.services) || !p.services
												? data.choices.services
												: [p.services, ...data.choices.services]
										)}
									/>
									<Field
										type="select"
										id="max-{p.rota}"
										label="Most a month"
										name="maxPerMonth"
										value={p.maxPerMonth}
										options={[{ value: '', label: 'Not said' }, ...opts(data.choices.maxPerMonth)]}
									/>
									<Button type="submit" size="sm" variant="secondary">Save</Button>
								</form>
							{/if}
							<form method="POST" action="?/rota" use:enhance>
								<Hidden fields={{ name: p.rota, on: 'no' }} />
								<Button type="submit" size="sm" variant="quiet">Take off the Creative rota</Button>
							</form>
						{/if}
					</div>
				</Card>
			</div>
		{/each}
	</AutoGrid>
{:else}
	<Card title="The Creative rota">
		<EmptyState title="Nobody is on the Creative rota yet" icon="team" kind="first">
			Add someone from the AV Roster, or someone new for Creative only.
			{#snippet action()}
				{#if data.canRoster}
					<Button variant="secondary" icon="plus" onclick={() => (adding = true)}>
						Add someone
					</Button>
				{/if}
			{/snippet}
		</EmptyState>
	</Card>
{/if}

{#if data.canRoster}
	<Sheet bind:open={adding} title="Add someone to the Creative rota" width="narrow">
		<div class="stack">
			<Card elevation="flat" title="Someone on the AV Roster">
				<form method="POST" action="?/rota" use:enhance={closeOnSave} class="stack">
					<Hidden fields={{ on: 'yes' }} />
					<Field
						type="select"
						id="add-name"
						label="Who"
						name="name"
						bind:value={addName}
						options={[{ value: '', label: 'Choose a name' }, ...opts(data.others)]}
					/>
					<Button type="submit" variant="secondary" disabled={!addName}>
						Add to the Creative rota
					</Button>
				</form>
			</Card>
			<Card elevation="flat" title="Someone new, Creative only">
				<form method="POST" action="?/contact" use:enhance={closeOnSave} class="stack">
					<Field id="new-full" label="Full name" name="full" autocomplete="off" required />
					<Field
						id="new-email"
						label="Email"
						name="email"
						type="email"
						autocomplete="off"
						required
					/>
					<Field
						id="new-rota"
						label="Rota name"
						name="rota"
						autocomplete="off"
						hint="Leave blank for their first name"
					/>
					<Button type="submit" variant="secondary">Add to the Creative rota</Button>
					<p class="adm-meta">Kept in the hub. No phone number is asked for.</p>
				</form>
			</Card>
		</div>
	</Sheet>
{/if}
