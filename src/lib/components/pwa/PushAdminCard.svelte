<script lang="ts">
	// Notifications to phones on /admin/setup: the one switch (off, test on my devices, on for
	// everyone) and "Send me a test". Admins change it; coordinators see how it stands.
	import Icon from '../Icon.svelte';
	import { Badge, Button, Card } from '../ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { NOT_ON_WORDS, type PushMode } from '#lib/push-rules.js';

	let {
		push,
		class: extra = ''
	}: {
		push: { keys: boolean; mode: PushMode; updatedBy: string; mine: boolean; canManage: boolean };
		class?: string;
	} = $props();

	let busy = $state('');
	const CHOICES: { mode: PushMode; label: string; how: string }[] = [
		{ mode: 'off', label: 'Off', how: 'Nothing is sent and nothing can subscribe.' },
		{ mode: 'test', label: 'Test on my devices', how: 'Only your own devices can be sent.' },
		{ mode: 'on', label: 'On for everyone', how: 'People turn it on per phone in Settings.' }
	];
	const live = $derived(push.keys && push.mode !== 'off');
	const word = $derived(
		!push.keys || push.mode === 'off' ? 'Off' : push.mode === 'test' ? 'Testing' : 'On'
	);
</script>

<Card class={extra} sem="phone-push" title="Notifications to phones" level={3}>
	{#snippet action()}
		<Badge tone={word === 'On' ? 'ok' : word === 'Testing' ? 'warn' : 'neutral'}>
			<Icon
				name={word === 'On' ? 'check' : word === 'Testing' ? 'wrench' : 'info'}
				size={14}
				stroke={2.6}
			/>
			{word}
		</Badge>
	{/snippet}
	<div class="body">
		{#if !push.keys}
			<p>{NOT_ON_WORDS}</p>
			<p class="quiet">The keys are not set on the server. The steps are in docs/SWITCH.md.</p>
		{:else if !live}
			<p>{NOT_ON_WORDS}</p>
		{:else if push.mode === 'test'}
			<p>
				Test mode: only {push.mine ? 'your' : `${push.updatedBy}'s`} devices can be sent anything.
			</p>
		{:else}
			<p>People get a buzz only for things that need them, quiet from 9pm to 8am.</p>
		{/if}

		{#if push.canManage && push.keys}
			<form
				method="POST"
				action="?/pushMode"
				use:busyEnhance={{ busy: (b) => b || (busy = ''), toast: true }}
			>
				<ul class="choices">
					{#each CHOICES as c (c.mode)}
						<li class:now={push.mode === c.mode}>
							<span class="words">
								<strong>
									{#if push.mode === c.mode}<Icon name="check" size={16} stroke={3} />{/if}
									{c.label}
									{#if push.mode === c.mode}<span class="visually-hidden">, chosen</span>{/if}
								</strong>
								<span>{c.how}</span>
							</span>
							{#if push.mode !== c.mode}
								<Button
									type="submit"
									name="mode"
									value={c.mode}
									size="sm"
									variant="secondary"
									busy={busy === c.mode}
									onclick={() => (busy = c.mode)}
									aria-label="Choose: {c.label}"
								>
									Choose
								</Button>
							{/if}
						</li>
					{/each}
				</ul>
			</form>
			{#if live}
				<form method="POST" action="?/pushTest" use:busyEnhance={{ toast: true }}>
					<Button type="submit" variant="secondary" icon="bell">Send me a test</Button>
				</form>
			{/if}
		{:else if !push.canManage}
			<p class="quiet">An admin turns this on or off.</p>
		{/if}
	</div>
</Card>

<style>
	.body {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-3);
	}
	p {
		margin: 0;
	}
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	form {
		width: 100%;
	}
	.choices {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
		gap: var(--s-2);
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-width: 0;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		box-shadow: inset 0 0 0 1px var(--ln);
		transition: background-color var(--dur-swap) var(--press);
	}
	li.now {
		background: var(--accbg);
		box-shadow: inset 0 0 0 2px var(--acc);
	}
	.words {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	strong {
		display: flex;
		align-items: center;
		gap: var(--s-1);
	}
	.words span {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
