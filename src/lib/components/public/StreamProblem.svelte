<script lang="ts">
	// "Stream not working?" under the Watch player, only while a service is on: three fixed
	// answers, one tap each, no typing (DESIGN.md "Recruiting blocks"). The tap lands on the
	// booth's fault list. The bot check is Turnstile, as on the sign-up form.
	import Button from '#lib/components/ui/Button.svelte';
	import { NETWORK_WORDS } from '#lib/forms/enhance.js';
	import { rise } from '#lib/motion.js';
	import { STREAM_PROBLEMS } from '#lib/stream-problem.js';
	import Turnstile from './Turnstile.svelte';
	import { CHECK_STUCK } from './turnstile-script.js';

	let ts: ReturnType<typeof Turnstile> | undefined = $state();
	let asking = $state(false);
	let stuck = $state(false);
	let busy = $state('');
	let said = $state('');
	let problem = $state('');

	async function send(choice: string) {
		if (busy) return;
		busy = choice;
		problem = '';
		try {
			let token = '';
			if (ts?.active()) {
				token = (await ts.ready()) ?? '';
				if (!token && ts.failed()) {
					problem = CHECK_STUCK;
					return;
				}
			}
			const res = await fetch('/watch/report', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ choice, 'cf-turnstile-response': token })
			});
			const data = (await res.json().catch(() => null)) as {
				ok?: boolean;
				message?: string;
			} | null;
			if (res.ok && data?.ok) said = data.message ?? 'Sent.';
			else problem = data?.message ?? 'That did not send. Please try again.';
		} catch {
			problem = NETWORK_WORDS;
		} finally {
			busy = '';
			// A token is single use.
			ts?.reset();
		}
	}
</script>

<form class="stream" aria-label="Stream not working?" onsubmit={(e) => e.preventDefault()}>
	{#if said}
		<p role="status" in:rise>{said}</p>
	{:else}
		<p>Stream not working? Tell the team:</p>
		<div class="choices">
			{#each STREAM_PROBLEMS as p (p.id)}
				<Button
					type="button"
					variant="secondary"
					busy={busy === p.id}
					busyLabel={asking ? 'Tick the box' : 'Sending'}
					onclick={() => send(p.id)}
				>
					{p.label}
				</Button>
			{/each}
		</div>
		<Turnstile bind:this={ts} action="stream" bind:asking bind:stuck />
		{#if problem}<p class="problem" role="alert" in:rise>{problem}</p>{/if}
	{/if}
</form>

<style>
	.stream {
		display: grid;
		gap: var(--pub-stack-1);
		min-width: 0;
	}
	p {
		margin: 0;
		color: var(--pub-quiet);
		line-height: var(--lh-body);
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.problem {
		color: inherit;
	}
</style>
