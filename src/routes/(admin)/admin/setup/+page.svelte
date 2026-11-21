<script lang="ts">
	import { fmtDay, fmtStamp } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<div class="page-wrap">
	{#if !data.setup}
		<section class="adm-card"><p>No rota copy yet. It appears after the first sync.</p></section>
	{:else}
		<div class="adm-grid two">
			<section class="adm-card" aria-labelledby="svc">
				<h2 id="svc">Services</h2>
				<ul class="adm-list">
					{#each data.setup.services as s (s.name)}
						<li>
							<strong>{s.name}</strong>
							<span>Before the swap {s.before}, after it {s.after}</span>
						</li>
					{/each}
				</ul>
				<p>
					Swap date:
					<strong>{data.setup.swapDate ? fmtDay(data.setup.swapDate) : 'none set'}</strong>
				</p>
			</section>
			<section class="adm-card" aria-labelledby="coord">
				<h2 id="coord">Coordinators</h2>
				<p>{data.setup.coordinators || 'None named in Setup'}</p>
				<p class="adm-muted">
					Only the people named here can change the Schedule from the hub. Change the list in the
					Setup tab of the Sheet.
				</p>
			</section>
			<section class="adm-card" aria-labelledby="sp">
				<h2 id="sp">Special services</h2>
				{#if data.setup.specials.length === 0}
					<p>None listed.</p>
				{:else}
					<ul class="adm-list">
						{#each data.setup.specials as sp, i (i)}
							<li><strong>{sp.service}</strong><span>{sp.when}, {sp.times}</span></li>
						{/each}
					</ul>
				{/if}
			</section>
			{#if data.syncedAt}
				<section class="adm-card" aria-labelledby="sync">
					<h2 id="sync">Rota copy</h2>
					<p>Last updated from the Sheet {fmtStamp(data.syncedAt)}.</p>
				</section>
			{/if}
		</div>
	{/if}
</div>
