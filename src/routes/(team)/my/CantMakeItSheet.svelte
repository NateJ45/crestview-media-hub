<script lang="ts">
	// A native <dialog>: a bottom sheet on phones, a centred dialog from 1024px. Esc and the
	// close buttons close it; focus stays inside while it is open (showModal does that).
	import type { SundayCard } from '#lib/server/team-sundays.js';
	import CantMakeItForm from './CantMakeItForm.svelte';

	let { card = $bindable(null), coordinators }: { card: SundayCard | null; coordinators: string } =
		$props();

	let dialog = $state<HTMLDialogElement>();

	$effect(() => {
		if (card && dialog && !dialog.open) dialog.showModal();
	});

	function close() {
		dialog?.close();
	}
</script>

<dialog
	bind:this={dialog}
	class="sheet"
	aria-labelledby="cmi-h"
	onclose={() => (card = null)}
	onclick={(e) => {
		if (e.target === dialog) close();
	}}
>
	{#if card}
		<div class="in">
			<div class="grab" aria-hidden="true"></div>
			{#key card.id}
				<CantMakeItForm {card} {coordinators} headingId="cmi-h" onclose={close} />
			{/key}
		</div>
	{/if}
</dialog>

<style>
	.sheet {
		margin: auto auto 0;
		width: 100%;
		max-width: 100%;
		max-height: 92dvh;
		padding: 0;
		border: 0;
		border-radius: 26px 26px 0 0;
		background: var(--sf);
		color: var(--ink);
		box-shadow: 0 -12px 40px rgba(2, 16, 40, 0.25);
		overflow-y: auto;
	}
	.sheet[open] {
		animation: up 520ms var(--ease-out) both;
	}
	.sheet::backdrop {
		background: var(--scrim);
	}
	.in {
		padding: 10px 18px max(28px, env(safe-area-inset-bottom));
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.grab {
		align-self: center;
		width: 44px;
		height: 5px;
		border-radius: 999px;
		background: var(--ln2);
	}
	@keyframes up {
		from {
			transform: translateY(100%);
		}
	}
	@media (min-width: 1024px) {
		.sheet {
			margin: auto;
			width: min(560px, calc(100vw - 48px));
			border-radius: 22px;
			box-shadow: 0 24px 60px rgba(2, 16, 40, 0.35);
		}
		.sheet[open] {
			animation-name: rise;
			animation-duration: 360ms;
		}
		.in {
			padding: 28px 32px 30px;
		}
		.grab {
			display: none;
		}
		@keyframes rise {
			from {
				opacity: 0;
				transform: translateY(16px) scale(0.98);
			}
		}
	}
</style>
