<script lang="ts">
	import { SLOT_INFO } from '#lib/admin-info.js';
	import { fmtDay, fmtStamp } from './format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<div class="page-wrap">
	<div class="adm-stats">
		<p class="adm-stat"><strong>{data.openCount}</strong><span>open slots, next 8 weeks</span></p>
		<p class="adm-stat">
			<strong>{data.weeks.length}</strong><span>Sundays with a gap</span>
		</p>
		<p class="adm-stat"><strong>{data.onRotaCount}</strong><span>people on the rota</span></p>
		<p class="adm-stat">
			<strong>{data.signIns.length}</strong><span>people using the hub</span>
		</p>
	</div>

	<div class="adm-grid">
		<section class="adm-card" aria-labelledby="open">
			<h2 id="open">Open slots</h2>
			{#if data.weeks.length === 0}
				<p>Every job is filled for the next eight weeks.</p>
			{:else}
				<ul class="adm-list">
					{#each data.weeks as w (w.date)}
						<li>
							<strong>{fmtDay(w.date)}</strong>
							<span class="adm-tags">
								{#each w.slots as s (`${s.id}:${s.slot}`)}
									<span class="job {SLOT_INFO[s.slot].tone}">
										{SLOT_INFO[s.slot].job}, {SLOT_INFO[s.slot].short}
									</span>
								{/each}
							</span>
						</li>
					{/each}
				</ul>
			{/if}
			<a class="tap btn-main" href="/admin/schedule">Fill them in the Schedule</a>
		</section>

		<section class="adm-card" aria-labelledby="who">
			<h2 id="who">Who has signed in</h2>
			{#if data.signIns.length === 0}
				<p>Nobody has signed in yet.</p>
			{:else}
				<ul class="adm-list">
					{#each data.signIns as s (s.rota)}
						<li><span>{s.rota}</span><span class="adm-muted">{fmtStamp(s.lastSeen)}</span></li>
					{/each}
				</ul>
			{/if}
			{#if data.syncedAt}
				<p class="adm-muted">Rota copy last updated {fmtStamp(data.syncedAt)}.</p>
			{/if}
		</section>
	</div>
</div>
