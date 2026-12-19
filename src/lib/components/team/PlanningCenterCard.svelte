<script lang="ts">
	// Switches, admins only (worship.planning; it was on /admin/worship before step 11): reading Planning Center Services plans into
	// the worship order (server/planning-center.ts). Built as a setup card (DESIGN.md "Planning
	// Center card"): the state in a word, three plain facts about what is read and when, the three
	// things it needs as a checklist (token, switch, optional webhook), the plans coming as
	// readouts, then which service type is which service (dimmed until it is on). Nothing here
	// fetches: the 5-minute pull does, and the webhook after a plan changes.
	import { inTimeOrder } from '#lib/service-sort.js';
	import { serviceName } from '#lib/catalog.js';
	import { enhance } from '$app/forms';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import Card from '../ui/Card.svelte';
	import Field from '../ui/Field.svelte';
	import StatusChip from '../ui/StatusChip.svelte';
	import Switch from '../ui/Switch.svelte';
	import { receivedLabel } from '#lib/worship.js';
	import type { PcoState } from '#lib/server/planning-center.js';

	let { pco }: { pco: PcoState } = $props();

	// svelte-ignore state_referenced_locally
	let traditional = $state(pco.traditional ?? '');
	// svelte-ignore state_referenced_locally
	let contemporary = $state(pco.contemporary ?? '');

	const options = $derived([
		{ value: '', label: 'Work it out from the name' },
		...pco.types.map((t) => ({ value: t.id, label: t.name }))
	]);
	const chip = $derived(
		pco.on
			? { state: 'state-on', label: 'On' }
			: pco.wanted
				? { state: 'state-waiting', label: 'Waiting for the token' }
				: { state: 'state-off', label: 'Off' }
	);
	const usedFor = $derived(
		pco.types
			.filter((t) => pco.uses[t.id])
			.map((t) => `${t.name} is ${pco.uses[t.id]}`)
			.join(', ')
	);
	const facts = [
		{
			icon: 'list',
			text: 'Reads each item’s title, length and place in the plan. Never people, notes or team schedules.'
		},
		{
			icon: 'layers',
			text: 'A plan comes first for its Sunday and service. The emailed order stays as the fallback, and is still on the order page.'
		},
		{
			icon: 'clock',
			text: 'Reads every 10 minutes in the background, or at once with the webhook. Never when someone opens a page.'
		}
	] as const;
</script>

<Card class="pco-card" title="Planning Center" level={2} pad="lg">
	<div class="lead">
		<StatusChip state={chip.state} label={chip.label} />
		{#if pco.okAt}<span class="quiet">Last read {receivedLabel(pco.okAt)}</span>{/if}
	</div>

	<ul class="facts">
		{#each facts as f (f.icon)}
			<li>
				<span class="glyph" aria-hidden="true"><Icon name={f.icon} size={16} /></span>
				<span>{f.text}</span>
			</li>
		{/each}
	</ul>

	<ol class="steps" aria-label="What it needs">
		<li>
			<StatusChip
				state={pco.ready ? 'state-done' : 'state-waiting'}
				label={pco.ready ? 'Set' : 'Not yet'}
			/>
			<div class="what">
				<span class="name">The token</span>
				<span class="quiet">
					{pco.ready
						? 'In place.'
						: 'A church Planning Center admin makes one, then the hub admin puts it in. Needs setting up by an admin first.'}
				</span>
			</div>
		</li>
		<li>
			<form method="POST" action="?/pco" use:enhance class="switch">
				<Switch checked={pco.wanted} label="Read Planning Center plans" onValue="1" offValue="0" />
			</form>
			<div class="what">
				<span class="name">Switched on</span>
				<span class="quiet">
					{pco.wanted
						? 'Switching off brings the emailed orders back at once.'
						: 'Nothing is read until this is on.'}
				</span>
			</div>
		</li>
		<li>
			<StatusChip
				state={pco.webhook ? 'state-done' : 'state-off'}
				label={pco.webhook ? 'Set' : 'Optional'}
			/>
			<div class="what">
				<span class="name">The webhook</span>
				<span class="quiet">
					{pco.webhook
						? 'Plan changes arrive at once.'
						: 'Without it, plan changes arrive within 10 minutes.'}
				</span>
			</div>
		</li>
	</ol>

	{#if pco.problem}
		<p class="problem" role="status">
			<StatusChip state="state-check" />
			<span>{pco.problem}</span>
		</p>
	{/if}

	{#if pco.on}
		<dl class="readouts">
			{#each inTimeOrder(['Traditional', 'Contemporary'] as const) as s (s)}
				<div class="readout">
					<dt>{serviceName(s)}</dt>
					<dd>
						<span class="n">{pco.upcoming[s]}</span>
						{pco.upcoming[s] === 1 ? 'plan coming' : 'plans coming'}
					</dd>
				</div>
			{/each}
		</dl>
	{/if}

	{#if pco.types.length}
		<form class="types" class:dim={!pco.on} method="POST" action="?/pcoTypes" use:enhance>
			<fieldset disabled={!pco.on}>
				<legend>Which plans are which service</legend>
				<div class="row">
					{#each inTimeOrder(['Traditional', 'Contemporary'] as const) as s (s)}
						{#if s === 'Contemporary'}
							<Field
								id="pco-cont"
								label={serviceName(s)}
								type="select"
								name="contemporary"
								bind:value={contemporary}
								{options}
							/>
						{:else}
							<Field
								id="pco-trad"
								label={serviceName(s)}
								type="select"
								name="traditional"
								bind:value={traditional}
								{options}
							/>
						{/if}
					{/each}
					<Button type="submit" size="sm" variant="secondary">Save</Button>
				</div>
			</fieldset>
			{#if usedFor}<p class="quiet">Now: {usedFor}. Any other service type is never read.</p>{/if}
		</form>
	{/if}
</Card>

<style>
	:global(.pco-card) {
		margin-top: var(--s-4);
	}
	.lead {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.facts {
		display: grid;
		grid-template-columns: 1fr;
		gap: var(--s-3);
		margin: var(--s-4) 0;
		padding: 0;
		list-style: none;
	}
	.facts li {
		display: flex;
		gap: var(--s-2);
		align-items: flex-start;
		max-width: 46ch;
		color: var(--ink2);
	}
	.glyph {
		display: inline-flex;
		flex: none;
		margin-top: var(--s-1);
		color: var(--ink);
	}
	.steps {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--ln);
	}
	.steps li {
		display: grid;
		grid-template-columns: 7.5rem 1fr; /* raw-ok: chip column, keeps the three rows aligned */
		gap: var(--s-3);
		align-items: center;
		min-height: var(--row-list);
		padding: var(--s-2) 0;
		border-bottom: 1px solid var(--ln);
	}
	.steps li > :global(:first-child) {
		justify-self: start;
	}
	.what {
		display: grid;
		gap: var(--s-1);
	}
	.name {
		font-weight: var(--w-semi);
	}
	.switch {
		display: contents;
	}
	.problem {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		align-items: center;
		margin: var(--s-3) 0 0;
	}
	.readouts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-6);
		margin: var(--s-4) 0 0;
	}
	.readout dt {
		color: var(--ink2);
		font-size: var(--t-xs);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.readout dd {
		margin: 0;
		color: var(--ink2);
	}
	.n {
		color: var(--ink);
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.types {
		margin-top: var(--s-5);
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.types.dim {
		opacity: 0.55; /* raw-ok: dimmed until it is on */
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		margin-bottom: var(--s-2);
		font-weight: var(--w-semi);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3);
	}
	@media (min-width: 1024px) {
		.facts {
			grid-template-columns: repeat(3, 1fr);
			gap: var(--s-5);
		}
	}
	@media (max-width: 479.98px) {
		.steps li {
			grid-template-columns: 1fr;
			gap: var(--s-1);
		}
		/* A switch keeps its words beside it, not under it. */
		.steps li:has(.switch) {
			grid-template-columns: auto 1fr;
			gap: var(--s-3);
		}
	}
</style>
