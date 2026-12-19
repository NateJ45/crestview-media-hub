<script lang="ts">
	// Booth links, the `?show=booth` part of /admin/switches (DESIGN.md "Booth lamps"): one status tile per booth
	// product (OBS, ProPresenter, the desk) with its lamp and a word for how it is doing, when
	// the bridge last sent anything for it, and its switch; then a short note on how the bridge
	// connects. A lamp is always beside its word: ready or streaming (green), not heard from or
	// not open yet (calm grey), amber only for dropped frames, never red. Off is neutral.
	import { enhance } from '$app/forms';
	import Card from '#lib/components/ui/Card.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import RowsCard from '#lib/components/ui/RowsCard.svelte';
	import SettingRow from '#lib/components/ui/SettingRow.svelte';
	import Switch from '#lib/components/ui/Switch.svelte';
	import StatusChip from '#lib/components/ui/StatusChip.svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import { agoWords, PRODUCT_WORDS } from '#lib/booth.js';
	import type { BoothLinksData } from '#lib/booth.js';
	import type { SwitchesView } from '#lib/switches-views.js';
	import ShowMenu from '../switches/ShowMenu.svelte';

	let {
		data,
		form,
		views = []
	}: {
		data: BoothLinksData;
		form: { message?: string } | null;
		/** The parts of Switches this person may open (the Show menu is drawn for more than one). */
		views?: readonly SwitchesView[];
	} = $props();
	const services = $derived(data.services ?? []);
	const now = $derived(new Date(data.now));
	const heardWords = (iso: string | null) =>
		iso ? `Last heard from ${agoWords(iso, now)}.` : 'Not heard from yet.';
	// The settings' names are for the person who sets them: admins only, behind a fold.
	const showSetup = $derived(can(page.data.myRoles, 'integrations.manage'));
	const withSetup = $derived(services.filter((s) => s.secrets.length > 0));
	const onCount = $derived(data.links.filter((l) => l.enabled).length);
	const lampOf = (product: keyof typeof PRODUCT_WORDS) =>
		data.lamps?.find((x) => x.key === PRODUCT_WORDS[product].key) ?? null;
	const toneOf = (t: 'ok' | 'warn' | 'quiet') => (t === 'quiet' ? 'neutral' : t);
</script>

<ContentHeader title={views.length > 1 ? 'Switches' : 'Booth links'}>
	{#snippet primary()}<ShowMenu view="booth" {views} />{/snippet}
</ContentHeader>

<div class="page">
	<p class="sum">
		<strong>{onCount} of {data.links.length} on.</strong>
	</p>

	<ul class="grid" aria-label="Booth links" data-tour="booth-lamps">
		{#each data.links as l (l.product)}
			{@const w = PRODUCT_WORDS[l.product]}
			{@const lamp = lampOf(l.product)}
			<li>
				<Card sem={w.sem} title={w.name} pad="md" class="tile">
					<div class="body">
						{#if l.enabled && lamp}
							<StatusChip tone={toneOf(lamp.tone)} icon="dot" label={lamp.readout} />
							<p class="words">{lamp.words}.</p>
						{:else if l.enabled}
							<StatusChip tone="neutral" icon="dot" label="Waiting" />
							<p class="words">Waiting for the booth PC.</p>
						{:else}
							<p class="words">Nothing is kept while it is off.</p>
						{/if}
						<p class="what">{w.what}</p>
						<p class="what">{heardWords(l.heardAt)}</p>
					</div>
					<div class="foot">
						<StatusChip tone="neutral" icon="shield" label="Read only" />
						<form method="post" action="?/switch" use:enhance>
							<input type="hidden" name="product" value={l.product} />
							<Switch checked={l.enabled} label={w.name} />
						</form>
					</div>
				</Card>
			</li>
		{/each}
	</ul>
	{#if form?.message}<p class="msg" role="status">{form.message}</p>{/if}

	<div class="measure">
		<RowsCard title="Outside services" sem="systems">
			<SettingRow
				label="All off until you switch them on"
				hint="Some need setting up by an admin first; each row says where it stands. They run only on the 5-minute check, never when someone opens a page, and each only adds a short line for the chat to show later."
			/>
			{#each services as sv (sv.key)}
				<SettingRow
					label={sv.name}
					hint={sv.what}
					consequence={sv.enabled ? undefined : `${sv.state}.`}
				>
					<form method="post" action="?/service" use:enhance>
						<input type="hidden" name="key" value={sv.key} />
						<Switch
							checked={sv.enabled}
							label={sv.enabled || sv.canSwitchOn ? sv.name : `${sv.name}: ${sv.state}`}
							disabled={!sv.enabled && !sv.canSwitchOn}
						/>
					</form>
				</SettingRow>
			{/each}
			{#if showSetup && withSetup.length}
				<details class="setup">
					<summary>Setup details</summary>
					<p>
						For the admin who looks after the hub's Worker. These are set outside the hub
						(docs/SWITCH.md, "Outside services"); their values are never shown here.
					</p>
					<dl>
						{#each withSetup as sv (sv.key)}
							<div>
								<dt>{sv.name}</dt>
								<dd>
									{#each sv.secrets as name (name)}<code>{name}</code>{/each}
								</dd>
							</div>
						{/each}
					</dl>
				</details>
			{/if}
		</RowsCard>
	</div>

	<div class="measure">
		<RowsCard title="How the bridge connects" sem="systems">
			<SettingRow label="Last heard from" hint={heardWords(data.heard)} />
			<SettingRow
				label="How it connects"
				hint="A small program on the booth PC reads the gear on the booth network and connects out to the hub over one signed link. Nothing on the booth network is opened to the internet."
			/>
			<SettingRow
				label="Setting it up"
				hint="An admin installs it on the booth PC once, so it starts with Windows, then each link is switched on here. Nothing to do on a Sunday."
			/>
			<SettingRow
				label="Booth TV"
				hint="A full-screen page for the screen in the booth: the run of service, the clock, who is on and these lamps. Open it there, signed in, and leave it."
			>
				<Button href="/booth" variant="secondary" size="sm">Open the booth TV</Button>
			</SettingRow>
		</RowsCard>
	</div>
</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
		min-width: 0;
	}
	.sum,
	.msg {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.sum strong {
		color: var(--ink);
		font-weight: var(--w-bold);
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
	}
	.grid > li {
		display: flex;
		min-width: 0;
	}
	.grid > li > :global(.tile) {
		flex: 1;
		display: flex;
		flex-direction: column;
	}
	@media (min-width: 640px) {
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.body {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
		flex: 1;
	}
	.words {
		margin: 0;
		font-size: var(--t-base);
		color: var(--ink);
	}
	.what {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.setup {
		padding: var(--s-3) var(--card-pad) var(--s-4);
		border-top: 1px solid var(--line);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.setup summary {
		padding: var(--s-3) 0;
		font-weight: var(--w-semi);
		color: var(--ink);
		cursor: pointer;
	}
	.setup p {
		margin: 0 0 var(--s-3);
		max-width: 62ch;
	}
	.setup dl {
		display: grid;
		gap: var(--s-2);
		margin: 0;
	}
	.setup dl > div {
		display: grid;
		gap: var(--s-1);
	}
	@media (min-width: 640px) {
		.setup dl > div {
			grid-template-columns: minmax(0, 16rem) minmax(0, 1fr);
			gap: var(--s-3);
		}
	}
	.setup dt {
		color: var(--ink);
	}
	.setup dd {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
		margin: 0;
	}
	.setup code {
		font-size: var(--t-xs);
		overflow-wrap: anywhere;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		margin-top: var(--s-4);
		padding-top: var(--s-3);
		border-top: 1px solid var(--line);
	}
</style>
