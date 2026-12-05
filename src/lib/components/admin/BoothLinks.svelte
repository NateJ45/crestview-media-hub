<script lang="ts">
	// Booth links, /admin/setup/integrations (DESIGN.md "Booth lamps"): one settings row per booth product with its switch,
	// "Read only" and when the bridge last sent anything for it; then the lamps as the team sees
	// them, and how the bridge is set up. Off is neutral, never red.
	import { enhance } from '$app/forms';
	import RowsCard from '#lib/components/ui/RowsCard.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import SettingRow from '#lib/components/ui/SettingRow.svelte';
	import Switch from '#lib/components/ui/Switch.svelte';
	import StatusChip from '#lib/components/ui/StatusChip.svelte';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import SystemsStrip from '#lib/components/admin/SystemsStrip.svelte';
	import { agoWords, PRODUCT_WORDS } from '#lib/booth.js';
	import type { BoothLinksData } from '#lib/booth.js';

	let { data, form }: { data: BoothLinksData; form: { message?: string } | null } = $props();
	const now = $derived(new Date(data.now));
	const heardWords = (iso: string | null) =>
		iso ? `Last heard from ${agoWords(iso, now)}.` : 'Not heard from yet.';
	const onCount = $derived(data.links.filter((l) => l.enabled).length);
</script>

<ContentHeader status="Read only: the hub never changes OBS, ProPresenter or the desk." />

<div class="split-wrap">
	<div class="split">
		<div class="stack" style="gap: var(--s-6)">
			<RowsCard
				title="Links"
				sem="booth"
				figure="{onCount} of {data.links.length} on"
				help="Each one is off until you switch it on. Switching off forgets what it last said."
			>
				{#each data.links as l (l.product)}
					{@const w = PRODUCT_WORDS[l.product]}
					<SettingRow label={w.name} hint="{w.what} {heardWords(l.heardAt)}">
						<div class="ctl">
							<StatusChip tone="neutral" icon="shield" label="Read only" />
							<form method="post" action="?/switch" use:enhance>
								<input type="hidden" name="product" value={l.product} />
								<Switch checked={l.enabled} label={w.name} />
							</form>
						</div>
					</SettingRow>
				{/each}
			</RowsCard>
			{#if form?.message}<p class="msg" role="status">{form.message}</p>{/if}
		</div>

		<div class="stack" style="gap: var(--s-6)">
			<RowsCard title="The bridge on the booth PC" sem="systems">
				<SettingRow label="Last heard from" hint={heardWords(data.heard)} />
				<SettingRow
					label="How it connects"
					hint="A small program on the booth PC reads the gear on the booth network and connects out to the hub over one signed link. Nothing on the booth network is opened to the internet."
				/>
				<SettingRow
					label="Setting it up"
					hint="Install it to start with Windows on the booth PC (bridge/README.md in the hub's code), give it the bridge secret, then switch each link on here."
				/>
				<SettingRow
					label="Booth TV"
					hint="A full-screen page for the screen in the booth: the run of service, the clock, who is on and these lamps. Open it there, signed in, and leave it."
				>
					<Button href="/booth" variant="secondary" size="sm">Open the booth TV</Button>
				</SettingRow>
			</RowsCard>
			{#if data.lamps}
				<section class="stack" style="gap: var(--s-2)" aria-label="What the team sees">
					<p class="lbl">What the team sees on This Sunday</p>
					<SystemsStrip lamps={data.lamps} label="Booth lamps" tour="booth-lamps" />
				</section>
			{/if}
		</div>
	</div>
</div>

<style>
	.ctl {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.msg,
	.lbl {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.lbl {
		font-weight: var(--w-bold);
	}
</style>
