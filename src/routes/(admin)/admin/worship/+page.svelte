<script lang="ts">
	// Worship documents (CMS 9): what came in per Sunday, newest first. Coordinators can archive a
	// wrong file, move it to another Sunday, service or kind, or read it again.
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { Badge, Button, Card, EmptyState } from '#lib/components/ui/index.js';
	import { longDate } from '#lib/team.js';
	import { kindName, receivedLabel, WORSHIP_KINDS, WORSHIP_SERVICES } from '#lib/worship.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const manage = $derived(can(page.data.myRoles, 'worship.manage'));
	let open = $state<string | null>(null);

	let busy = $state(false);
	const done = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
			open = null;
		};
	};
	const size = (n: number) =>
		n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;
</script>

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">
			The planner's Wednesday email is collected every two hours on Wednesday and Thursday
			afternoons. The last five weeks are here.
		</span>
	{/snippet}
</AdminHeader>

{#if form?.done}<p class="msg ok" role="status">{form.done}</p>{/if}
{#if form?.problem}<p class="msg bad" role="alert">{form.problem}</p>{/if}

{#if !data.sundays.length}
	<Card pad="lg">
		<EmptyState title="Nothing has come in yet" icon="book">
			The first documents arrive after the next Wednesday email.
		</EmptyState>
	</Card>
{:else}
	<div class="weeks">
		{#each data.sundays as w (w.sunday)}
			<Card
				title={longDate(w.sunday)}
				figure="{w.files.length} {w.files.length === 1 ? 'file' : 'files'}"
				pad="flush"
			>
				<ul class="rows">
					{#each w.files as f (f.id)}
						<li class="row" class:archived={f.status === 'archived'}>
							<div class="main">
								<a
									class="name"
									href="/worship/{f.id}{f.ext === 'pdf' ? '' : '?download'}"
									target={f.ext === 'pdf' ? '_blank' : undefined}
									rel="noopener"
								>
									{f.fileName}
								</a>
								<span class="meta">
									<Badge tone={f.service === 'Contemporary' ? 'svcC' : 'svcT'}>{f.service}</Badge>
									<Badge>{kindName(f.kind)}</Badge>
									{#if f.status === 'archived'}<Badge tone="warn">Archived</Badge>{/if}
									<span>{size(f.bytes)}, received {receivedLabel(f.receivedAt)}</span>
									{#if f.read}<span>{f.read}</span>{/if}
									{#if f.updatedBy !== 'Import'}<span>Changed by {f.updatedBy}</span>{/if}
								</span>
							</div>
							{#if manage}
								<div class="acts">
									{#if f.status === 'active'}
										<form method="POST" action="?/archive" use:enhance={done}>
											<input type="hidden" name="id" value={f.id} />
											<Button variant="secondary" type="submit" disabled={busy}>Archive</Button>
										</form>
									{:else}
										<form method="POST" action="?/unarchive" use:enhance={done}>
											<input type="hidden" name="id" value={f.id} />
											<Button variant="secondary" type="submit" disabled={busy}>Bring back</Button>
										</form>
									{/if}
									{#if f.ext === 'docx'}
										<form method="POST" action="?/reread" use:enhance={done}>
											<input type="hidden" name="id" value={f.id} />
											<Button variant="quiet" type="submit" disabled={busy}>Read again</Button>
										</form>
									{/if}
									<Button
										variant="quiet"
										aria-expanded={open === f.id}
										onclick={() => (open = open === f.id ? null : f.id)}
									>
										Move
									</Button>
								</div>
								{#if open === f.id}
									<form class="move" method="POST" action="?/move" use:enhance={done}>
										<input type="hidden" name="id" value={f.id} />
										<label>
											<span>Sunday</span>
											<input class="input" type="date" name="sunday" value={w.sunday} required />
										</label>
										<label>
											<span>Service</span>
											<select class="input" name="service" value={f.service}>
												{#each WORSHIP_SERVICES as s (s)}<option value={s}>{s}</option>{/each}
											</select>
										</label>
										<label>
											<span>What it is</span>
											<select class="input" name="kind" value={f.kind}>
												{#each WORSHIP_KINDS as k (k)}<option value={k}>
														{kindName(k)}
													</option>{/each}
											</select>
										</label>
										<Button type="submit" disabled={busy}>Save</Button>
									</form>
								{/if}
							{/if}
						</li>
					{/each}
				</ul>
			</Card>
		{/each}
	</div>
{/if}

<style>
	.weeks {
		display: grid;
		gap: var(--gutter);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-4);
		padding: var(--s-4) var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.row:first-child {
		border-top: 0;
	}
	.row.archived .name {
		color: var(--ink2);
	}
	.main {
		flex: 1 1 18rem;
		min-width: 0;
		display: grid;
		gap: var(--s-2);
	}
	.name {
		font-weight: 600;
		overflow-wrap: anywhere;
		min-height: var(--tap);
		display: inline-flex;
		align-items: center;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		color: var(--ink2);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.move {
		flex: 1 1 100%;
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--s-3);
	}
	.move label {
		display: grid;
		gap: var(--s-1);
		font-weight: 600;
		min-width: min(100%, 12rem);
	}
	.msg {
		margin: 0 0 var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	.msg.bad {
		color: var(--bad, var(--ink));
	}
</style>
