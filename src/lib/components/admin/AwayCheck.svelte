<script lang="ts">
	// The Away check (docs/REFERENCE.md "Away dates in the hub"): where the hub and the rota's own record disagree
	// about who is away, in two groups. Each button posts one action on /admin/away and settles
	// one row; nothing changes on its own. Calm words, never red.
	import { busyEnhance, menuAction } from '#lib/forms/enhance.js';
	import { Button, Card, SplitList, SplitRow } from '#lib/components/ui/index.js';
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
		pending: 'Not sent to the rota yet',
		refused: 'The rota did not take it',
		sent: 'Sent, but the rota no longer has it',
		none: 'Kept in the hub only'
	};
</script>

{#snippet copyAll()}
	<form method="POST" action="?/adoptAll" use:busyEnhance={{ toast: true }}>
		<Button type="submit" variant="secondary" size="sm" icon="check">Copy all into the hub</Button>
	</form>
{/snippet}

<div class="dash">
	{#if !diffs.length}
		<Card class="s-12" title="Nothing to settle" sem="dates">
			<p>
				Every away date from today on is the same in the hub and in the rota.
				{#if last}Last nightly check: {longDate(last.day)}.{/if}
			</p>
		</Card>
	{/if}

	{#if hubOnly.length}
		<Card class="s-12" title="Only in the hub" sem="dates" figure={String(hubOnly.length)}>
			<SplitList label="Only in the hub">
				{#each hubOnly as d (`${d.rowId}:${d.person}`)}
					{#if d.kind === 'hub-only'}
						<SplitRow
							term={d.person}
							menu={() =>
								canEdit
									? {
											label: d.person,
											groups: [
												[
													{
														label: 'Send to the rota',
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
								<span>{longDate(d.date)}</span>
								<small>{sheetWords[d.sheet]}</small>
							</span>
							{#snippet end()}
								{#if canEdit}
									<form method="POST" action="?/send" use:busyEnhance={{ toast: true }}>
										<input type="hidden" name="rowId" value={d.rowId} />
										<input type="hidden" name="person" value={d.person} />
										<Button type="submit" variant="secondary" size="sm" icon="check">
											Send to the rota
										</Button>
									</form>
									{#if d.awayKind === 'date'}
										<form method="POST" action="?/end" use:busyEnhance={{ toast: true }}>
											<input type="hidden" name="rowId" value={d.rowId} />
											<input type="hidden" name="person" value={d.person} />
											<Button type="submit" variant="quiet" size="sm" icon="close">
												End in the hub
											</Button>
										</form>
									{/if}
								{/if}
							{/snippet}
						</SplitRow>
					{/if}
				{/each}
			</SplitList>
		</Card>
	{/if}

	{#if sheetOnly.length || wishes.length}
		<Card
			class="s-12"
			title="Only in the rota"
			sem="dates"
			figure={String(sheetOnly.length + wishes.length)}
			action={canEdit ? copyAll : undefined}
		>
			{#if canEdit}
				<p class="fine">
					Anything the rota already has that the hub does not shows here. Copy it all in once, then
					settle new ones one at a time.
				</p>
			{/if}
			<SplitList label="Only in the rota">
				{#each sheetOnly as d (`${d.rowId}:${d.person}`)}
					{#if d.kind === 'sheet-only'}
						<SplitRow
							term={d.person}
							menu={() =>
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
								<span>{longDate(d.date)}</span>
								{#if d.endedInHub}<small>Taken back in the hub</small>{/if}
							</span>
							{#snippet end()}
								{#if canEdit}
									<form method="POST" action="?/adopt" use:busyEnhance={{ toast: true }}>
										<input type="hidden" name="rowId" value={d.rowId} />
										<input type="hidden" name="person" value={d.person} />
										<Button type="submit" variant="secondary" size="sm" icon="check">
											Copy into the hub
										</Button>
									</form>
								{/if}
							{/snippet}
						</SplitRow>
					{/if}
				{/each}
				{#each wishes as d (d.person)}
					{#if d.kind === 'wishes'}
						<SplitRow
							term={d.person}
							menu={() =>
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
							Never on: the Roster says {weeks(d.sheet)}, the hub says {weeks(d.hub)}
							{#snippet end()}
								{#if canEdit}
									<form method="POST" action="?/wishes" use:busyEnhance={{ toast: true }}>
										<input type="hidden" name="person" value={d.person} />
										<Button type="submit" variant="secondary" size="sm" icon="check">
											Use the Roster's
										</Button>
									</form>
								{/if}
							{/snippet}
						</SplitRow>
					{/if}
				{/each}
			</SplitList>
		</Card>
	{/if}
</div>

<style>
	.what {
		display: grid;
		min-width: 0;
	}
	.what small {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.fine {
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
