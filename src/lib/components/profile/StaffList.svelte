<script lang="ts">
	// Church staff under the team table on /my/team (docs/REFERENCE.md "Profiles and team directory",
	// DESIGN.md "Team directory and profiles"): the published `staff` list only, name, job title
	// and a tap-to-email line, with their photo (the initial on a tint when there is none; served
	// by /staff-photo, signed-in team only). No chips or profiles: they are not on the team. The
	// directory hides it when the list is empty or nothing matches; the editor's preview draws
	// the same component, and an empty list there says so.
	import Icon from '#lib/components/Icon.svelte';
	import { Avatar, SectionHeader } from '#lib/components/ui/index.js';
	import { staffPhotoSrc, type StaffMember } from '#lib/church-staff.js';

	let { staff, preview = false }: { staff: StaffMember[]; preview?: boolean } = $props();
</script>

<section class="staff" aria-labelledby={preview ? undefined : 'church-staff'}>
	<SectionHeader
		title="Church staff"
		id={preview ? undefined : 'church-staff'}
		count={staff.length}
		lede="The church's staff, with their work email."
	/>
	{#if !staff.length}
		<p class="none">Nobody listed yet, so the directory shows no staff section.</p>
	{/if}
	<ul class="grid">
		{#each staff as s (s.id)}
			<li class="cell">
				<Avatar
					name={s.name}
					size={56}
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
</section>

<style>
	.staff {
		display: grid;
		gap: var(--s-3);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.cell {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: start;
		gap: 0 var(--s-3);
		min-width: 0;
		padding: var(--s-3) var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.text {
		display: grid;
		flex: 1 1 0;
		align-content: start;
		gap: var(--s-h);
		min-width: 0;
	}
	.none {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.name {
		font-weight: var(--w-bold);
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
		grid-column: 1 / -1;
		justify-self: start;
		max-width: 100%;
		min-height: var(--btn-h);
		margin-top: var(--s-1);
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
</style>
