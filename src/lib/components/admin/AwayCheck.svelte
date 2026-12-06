<script lang="ts">
	// The Away check (docs/REFERENCE.md "Away dates in the hub"): where the hub and the rota Sheet disagree
	// about who is away, in two groups. Each button posts one action on /admin/away and settles
	// one row; nothing changes on its own. Calm words, never red.
	import { busyEnhance, menuAction } from '#lib/forms/enhance.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import { Button, Card } from '#lib/components/ui/index.js';
	import { longDate } from '#lib/team.js';
	import type { Difference } from '#lib/away-dates.js';

	let {
		diffs,
		last,
		canEdit
	}: {
		diffs: Difference[];
		/** The last nightly check (counts only), or null before the first. */
		last: { day: string } | null;
		/** rota.edit: may press the settle buttons. */
		canEdit: boolean;
	} = $props();

	const hubOnly = $derived(diffs.filter((d) => d.kind === 'hub-only'));
	const sheetOnly = $derived(diffs.filter((d) => d.kind === 'sheet-only'));
	const wishes = $derived(diffs.filter((d) => d.kind === 'wishes'));
	const weeks = (w: string[]) => (w.length ? `${w.join(', ')} Sunday` : 'none');
	const sheetWords: Record<string, string> = {
		pending: 'Not sent to the Sheet yet',
		refused: 'The Sheet did not take it',
		sent: 'Sent, but the Sheet no longer has it',
		none: 'Kept in the hub only'
	};
</script>

<div class="dash">
	{#if !diffs.length}
		<Card class="s-12" title="Nothing to settle" sem="dates">
			<p>
				Every away date from today on is the same in the hub and in the rota Sheet.
				{#if last}Last nightly check: {longDate(last.day)}.{/if}
			</p>
		</Card>
	{/if}

	{#if hubOnly.length}
		<Card class="s-12" title="Only in the hub" sem="dates" figure={String(hubOnly.length)}>
			<ul class="rows">
				{#each hubOnly as d (`${d.rowId}:${d.person}`)}
					{#if d.kind === 'hub-only'}
						<li
							use:contextMenu={() =>
								canEdit
									? {
											label: d.person,
											groups: [
												[
													{
														label: 'Send to the Sheet',
														icon: 'check',
														onselect: () =>
															menuAction('?/send', { rowId: d.rowId, person: d.person })
													},
													d.awayKind === 'date' && {
														label: 'End in the hub',
														icon: 'close',
														onselect: () =>
															menuAction('?/end', { rowId: d.rowId, person: d.person })
													}
												]
											]
										}
									: null}
						>
							<span class="what">
								<strong>{d.person}</strong>
								<span>{longDate(d.date)}</span>
								<small>{sheetWords[d.sheet]}</small>
							</span>
							{#if canEdit}
								<span class="acts">
									<form method="POST" action="?/send" use:busyEnhance={{ toast: true }}>
										<input type="hidden" name="rowId" value={d.rowId} />
										<input type="hidden" name="person" value={d.person} />
										<Button type="submit" variant="secondary" icon="check">
											Send to the Sheet
										</Button>
									</form>
									{#if d.awayKind === 'date'}
										<form method="POST" action="?/end" use:busyEnhance={{ toast: true }}>
											<input type="hidden" name="rowId" value={d.rowId} />
											<input type="hidden" name="person" value={d.person} />
											<Button type="submit" variant="quiet" icon="close">End in the hub</Button>
										</form>
									{/if}
								</span>
							{/if}
						</li>
					{/if}
				{/each}
			</ul>
		</Card>
	{/if}

	{#if sheetOnly.length || wishes.length}
		<Card
			class="s-12"
			title="Only in the Sheet"
			sem="dates"
			figure={String(sheetOnly.length + wishes.length)}
		>
			{#if canEdit}
				<form class="all" method="POST" action="?/adoptAll" use:busyEnhance={{ toast: true }}>
					<p class="fine">
						The first time the hub keeps away dates, everything the Sheet already has shows here.
						Copy it all in once, then settle new ones one at a time.
					</p>
					<Button type="submit" variant="secondary" icon="check">Copy all into the hub</Button>
				</form>
			{/if}
			<ul class="rows">
				{#each sheetOnly as d (`${d.rowId}:${d.person}`)}
					{#if d.kind === 'sheet-only'}
						<li
							use:contextMenu={() =>
								canEdit
									? {
											label: d.person,
											groups: [
												[
													{
														label: 'Copy into the hub',
														icon: 'check',
														onselect: () =>
															menuAction('?/adopt', { rowId: d.rowId, person: d.person })
													}
												]
											]
										}
									: null}
						>
							<span class="what">
								<strong>{d.person}</strong>
								<span>{longDate(d.date)}</span>
								{#if d.endedInHub}<small>Taken back in the hub</small>{/if}
							</span>
							{#if canEdit}
								<form method="POST" action="?/adopt" use:busyEnhance={{ toast: true }}>
									<input type="hidden" name="rowId" value={d.rowId} />
									<input type="hidden" name="person" value={d.person} />
									<Button type="submit" variant="secondary" icon="check">Copy into the hub</Button>
								</form>
							{/if}
						</li>
					{/if}
				{/each}
				{#each wishes as d (d.person)}
					{#if d.kind === 'wishes'}
						<li
							use:contextMenu={() =>
								canEdit
									? {
											label: d.person,
											groups: [
												[
													{
														label: "Use the Roster's",
														icon: 'check',
														onselect: () => menuAction('?/wishes', { person: d.person })
													}
												]
											]
										}
									: null}
						>
							<span class="what">
								<strong>{d.person}</strong>
								<span>Never on: the Roster says {weeks(d.sheet)}, the hub says {weeks(d.hub)}</span>
							</span>
							{#if canEdit}
								<form method="POST" action="?/wishes" use:busyEnhance={{ toast: true }}>
									<input type="hidden" name="person" value={d.person} />
									<Button type="submit" variant="secondary" icon="check">Use the Roster's</Button>
								</form>
							{/if}
						</li>
					{/if}
				{/each}
			</ul>
		</Card>
	{/if}
</div>

<style>
	.rows {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: 48px;
		padding-block: var(--s-2);
		border-bottom: 1px solid var(--ln);
	}
	.rows li:last-child {
		border-bottom: 0;
	}
	.what {
		display: grid;
		min-width: 0;
	}
	.what small {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* Buttons keep to the right edge, wrapped or not, so the column reads straight. */
	.rows li > form,
	.acts {
		margin-inline-start: auto;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--s-2);
	}
	.all {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		margin-bottom: var(--s-3);
	}
	.all .fine {
		flex: 1 1 18rem;
		margin: 0;
	}
</style>
