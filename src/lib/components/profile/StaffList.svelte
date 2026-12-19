<script lang="ts">
	// Church staff under the team table on /my/team (docs/REFERENCE.md "Profiles and team directory",
	// DESIGN.md "Team directory and profiles"): the published `staff` list only, name, job title
	// and a tap-to-email line, with their photo (the initial on a tint when there is none; served
	// by /staff-photo, signed-in team only). No chips or profiles: they are not on the team. The
	// directory hides it when the list is empty or nothing matches; the editor's preview draws
	// the same component, and an empty list there says so.
	import { page } from '$app/state';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import { editLinkFor } from '#lib/content-registry.js';
	import Icon from '#lib/components/Icon.svelte';
	import { Avatar, SectionHeader } from '#lib/components/ui/index.js';
	import { staffPhotoSrc, type StaffMember } from '#lib/church-staff.js';

	let { staff, preview = false }: { staff: StaffMember[]; preview?: boolean } = $props();
	// A quiet link to the list's editor, for people who may edit it (never in the editor's own preview).
	const editHref = $derived(preview ? null : editLinkFor('staff', page.data.myRoles));
</script>

<section class="staff" aria-labelledby={preview ? undefined : 'church-staff'}>
	<SectionHeader
		title="Church staff"
		id={preview ? undefined : 'church-staff'}
		count={staff.length}
	>
		{#snippet action()}
			{#if editHref}<EditThis href={editHref} label="Edit the staff list" />{/if}
		{/snippet}
	</SectionHeader>
	{#if !staff.length}
		<p class="none">Nobody listed yet, so the directory shows no staff section.</p>
	{:else}
		<ul class="rows">
			{#each staff as s (s.id)}
				<li class="row">
					<Avatar
						name={s.name}
						size={40}
						face={s.photo ? { kind: 'photo', id: s.photo } : null}
						photoSrc={staffPhotoSrc}
					/>
					<div class="text">
						<span class="name">{s.name}</span>
						{#if s.title}<span class="title">{s.title}</span>{/if}
					</div>
					{#if s.email}
						<a class="mail" href="mailto:{s.email}" title={s.email}>
							<Icon name="mail" size={16} />
							<span class="visually-hidden">Email {s.name}:</span>
							<span class="addr">{s.email}</span>
						</a>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.staff {
		display: grid;
		gap: var(--s-3);
	}
	/* The same rows as the team list above it (DESIGN.md "Team directory and profiles"): one box,
	   a hairline between, the address under the name on a phone and in its own column from 720px. */
	.rows {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		overflow: clip;
	}
	.rows li + li {
		border-top: 1px solid var(--ln);
	}
	.row {
		display: grid;
		grid-template-columns: var(--s-10) minmax(0, 1fr);
		align-items: center;
		gap: 0 var(--s-3);
		min-width: 0;
		min-height: var(--row-phone);
		padding: var(--s-2) var(--s-4);
	}
	.row > :global(.av) {
		grid-row: 1 / span 2;
		align-self: start;
	}
	.text {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.none {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.name {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.title {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.mail {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		grid-column: 2;
		justify-self: start;
		max-width: 100%;
		min-width: 0;
		min-height: var(--btn-h);
		color: var(--acc);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.mail :global(svg) {
		flex: none;
	}
	.addr {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	@media (pointer: coarse) {
		.mail {
			min-height: var(--tap);
		}
	}
	@media (min-width: 720px) {
		.row {
			grid-template-columns: var(--s-10) minmax(14rem, 1fr) minmax(0, 1fr);
			gap: var(--s-4);
			min-height: var(--row-list);
		}
		.row > :global(.av) {
			grid-row: auto;
			align-self: center;
		}
		.text {
			grid-template-columns: minmax(0, auto) minmax(0, 1fr);
			align-items: baseline;
			column-gap: var(--s-3);
		}
		.mail {
			grid-column: auto;
			justify-self: end;
		}
	}
</style>
