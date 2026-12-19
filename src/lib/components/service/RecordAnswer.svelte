<script lang="ts">
	// "They told me": a leader writes down the answer somebody gave them, after a call say
	// (docs/REFERENCE.md "Recorded answers"). Two buttons, yes and can't; a can't first says what it
	// does and who hears of it, and is sent only by the second press. What is recorded says who
	// wrote it down and can be taken back, here and from the message. Used by the service page's
	// panel, the Schedule desks and the band desk; every press is the service page's own `record`.
	import { Button } from '#lib/components/ui/index.js';
	import { expand } from '#lib/motion.js';
	import { cantDoes, type RecordInfo } from '#lib/recorded.js';
	import { toast } from '#lib/toast.svelte.js';
	import { postLead } from './lead-post.js';

	let {
		name,
		answer,
		kind,
		fields,
		info,
		path,
		action = 'record',
		fold = false,
		ondone
	}: {
		/** First name. */
		name: string;
		/** The answer as it stands: '' is not answered. */
		answer: 'yes' | 'no' | '';
		kind: 'rota' | 'own' | 'band' | 'choir';
		/** The place and the person the page saw: what `?/record` reads. */
		fields: Record<string, string>;
		info: RecordInfo;
		/** The service page the write goes to, from another page. */
		path?: string;
		/** The action the answer posts to: the service page's `record`, or the choir list's own name. */
		action?: string;
		/** In a list of places: one quiet button until it is wanted. */
		fold?: boolean;
		ondone?: () => void;
	} = $props();

	const uid = $props.id();
	let busy = $state('');
	let problem = $state('');
	let asking = $state(false);
	let shown = $state(false);
	const either = $derived(kind === 'band' || kind === 'choir');

	async function send(what: 'yes' | 'no' | 'undo') {
		busy = what;
		problem = '';
		// Undo goes to the same place, wherever the leader is by then.
		const at = path ?? location.pathname;
		const sent = { ...fields };
		const r = await postLead(action, { ...sent, answer: what }, at);
		busy = '';
		if (!r.ok) return void (problem = r.message);
		asking = false;
		shown = false;
		ondone?.();
		toast.show({
			message: r.message,
			tone: 'ok',
			undo:
				what === 'undo'
					? undefined
					: async () => {
							const u = await postLead(action, { ...sent, answer: 'undo' }, at);
							if (!u.ok) throw new Error(u.message);
						}
		});
	}
</script>

{#if info.by}
	<p class="by">
		Recorded by {info.by}
		<Button variant="quiet" size="sm" busy={busy === 'undo'} onclick={() => send('undo')}>
			Take it back
		</Button>
	</p>
{/if}
{#if fold && !info.own}
	<div class="fold">
		<Button variant="quiet" size="sm" aria-expanded={shown} onclick={() => (shown = !shown)}>
			Record an answer<span class="visually-hidden">{` for ${name}`}</span>
		</Button>
	</div>
{/if}
{#if !info.own && (!fold || shown)}
	<div class="rec" role="group" aria-labelledby="{uid}-h" transition:expand>
		<h3 id="{uid}-h">Did {name} tell you?</h3>
		<div class="btns">
			{#if answer !== 'yes' && (answer !== 'no' || either)}
				<Button
					variant="secondary"
					size="sm"
					disabled={!!busy}
					busy={busy === 'yes'}
					onclick={() => send('yes')}
				>
					Record a yes
				</Button>
			{/if}
			{#if answer !== 'no'}
				<Button
					variant="secondary"
					size="sm"
					disabled={!!busy}
					aria-expanded={asking}
					onclick={() => (asking = !asking)}
				>
					Record a can't
				</Button>
			{/if}
		</div>
		{#if asking && answer !== 'no'}
			<div class="ask" transition:expand>
				<p>{cantDoes(name, kind, info.told)}</p>
				<Button size="sm" busy={busy === 'no'} onclick={() => send('no')}>
					{name} can't make it
				</Button>
			</div>
		{/if}
	</div>
{/if}
{#if problem}<p class="problem" role="alert">{problem}</p>{/if}

<style>
	.by {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--s-2);
		margin: var(--s-2) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* The quiet button's words line up with the text above it. */
	.fold {
		display: flex;
		justify-self: start;
		margin-inline-start: calc(var(--s-4) * -1);
	}
	.rec {
		display: grid;
		gap: var(--s-2);
		margin-top: var(--s-3);
	}
	h3 {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
	}
	.btns {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.ask {
		display: grid;
		justify-items: start;
		gap: var(--s-3);
	}
	.ask p {
		margin: 0;
	}
	.problem {
		margin: var(--s-3) 0 0;
		color: var(--bad);
		font-size: var(--t-sm);
	}
</style>
