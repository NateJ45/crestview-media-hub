<script lang="ts">
	// Send history for the short emails: when each went out, which email, to how many people,
	// and the subject line used. Previews to the test address are marked. Counts only: no names.
	import { Badge, Button, Card, EmptyState } from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtStamp } from '../../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<AdminHeader
	title="Send history"
	lede="Each time the short emails go out, a line appears here: when, which email, and to how many people."
>
	{#snippet actions()}
		<Button href="/admin/emails" variant="quiet">All emails</Button>
	{/snippet}
</AdminHeader>

<div class="adm-gap">
	<Card pad="flush" title="Sent so far" figure={data.sent}>
		{#if data.rows.length}
			<div class="wrap">
				<table>
					<thead>
						<tr>
							<th scope="col">When</th>
							<th scope="col">Email</th>
							<th scope="col">People</th>
							<th scope="col">Subject line</th>
						</tr>
					</thead>
					<tbody>
						{#each data.rows as r (r.id)}
							<tr>
								<td><time datetime={r.at}>{fmtStamp(r.at)}</time></td>
								<td>
									{r.label}
									{#if r.purpose === 'preview'}<Badge>Test to Nathan only</Badge>{/if}
								</td>
								<td>
									{r.built}{#if r.built !== r.people}
										<span class="quiet"> of {r.people}</span>{/if}
								</td>
								<td class="subj">{r.subject}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<EmptyState title="Nothing has been sent yet" icon="mail">
				<p>
					The short emails are not switched on, so the Sheet still sends the usual emails. When they
					are switched on, every send is listed here.
				</p>
			</EmptyState>
		{/if}
	</Card>
</div>

<style>
	.wrap {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
	}
	th,
	td {
		padding: var(--s-3) var(--s-5);
		text-align: left;
		vertical-align: top;
		border-top: 1px solid var(--ln);
	}
	th {
		color: var(--ink2);
		font-weight: 600;
		border-top: 0;
	}
	td :global(.badge) {
		margin-left: var(--s-2);
	}
	.subj {
		overflow-wrap: anywhere;
	}
</style>
