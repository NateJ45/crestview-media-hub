<script lang="ts" generics="T extends string">
	// A pick-one list of role cards: a hidden radio per card, the label and a line of help,
	// and a tick on the chosen one. Used by the Roles screen's "Give someone a role" form.
	import Icon from '#lib/components/Icon.svelte';
	import RoleSees from '#lib/components/admin/RoleSees.svelte';
	import type { RolePreview } from '#lib/capability-words.js';

	let {
		options,
		value = $bindable(),
		name = 'role',
		legend = 'Which role',
		previewFor
	}: {
		options: { value: T; label: string; help: string }[];
		value: T;
		name?: string;
		legend?: string;
		/** When given, a "This role sees" panel opens under the chosen card (before Save). */
		previewFor?: (v: T) => RolePreview | null;
	} = $props();
</script>

<fieldset class="roles">
	<legend>{legend}</legend>
	<div class="role-list">
		{#each options as o (o.value)}
			<label class="role-card" class:on={value === o.value}>
				<input type="radio" {name} value={o.value} bind:group={value} class="visually-hidden" />
				<span class="role-text">
					<strong>{o.label}</strong>
					<span class="role-help">{o.help}</span>
				</span>
				<span class="role-tick" aria-hidden="true">
					{#if value === o.value}<Icon name="check" size={16} stroke={2.6} />{/if}
				</span>
			</label>
			{#if previewFor && value === o.value}
				{@const p = previewFor(o.value)}
				{#if p}
					<div class="role-sees"><RoleSees preview={p} title="This role sees" /></div>
				{/if}
			{/if}
		{/each}
	</div>
</fieldset>

<style>
	.roles {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
		container-type: inline-size;
	}
	.roles legend {
		padding: 0;
		margin-bottom: var(--s-2);
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.role-list {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-2);
	}
	@container (min-width: 720px) {
		.role-list {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	.role-sees {
		grid-column: 1 / -1;
		min-width: 0;
	}
	.role-card {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: 44px;
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		cursor: pointer;
	}
	.role-card:hover {
		background: var(--sf2);
	}
	.role-card.on {
		border-color: var(--acc);
		box-shadow: var(--ring-acc);
	}
	.role-card:focus-within {
		outline: 2px solid var(--acc);
		outline-offset: 2px;
	}
	.role-text {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.role-text strong {
		color: var(--ink);
	}
	.role-help {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.role-tick {
		flex: none;
		display: grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 50%;
		border: 1px solid var(--ln);
	}
	.role-card.on .role-tick {
		border-color: var(--acc);
		background: var(--acc);
		color: var(--sf);
	}
</style>
