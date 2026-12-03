<script lang="ts">
	// "Can you cover?": a coordinator's in-app ask, at the top of My Sundays. Yes puts you on
	// the rota through the Sheet (refused if someone else took it first); No hands it back.
	// Nothing here is emailed. Two big buttons, a plain answer after.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { invalidate } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import { Badge, Button, Card } from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import { longDate } from '#lib/team.js';
	import type { MyRequest } from '#lib/server/requests.js';

	let {
		requests,
		result = null
	}: {
		requests: MyRequest[];
		/** The answer action's result when posted without scripts. */
		result?: { request?: string; filled?: boolean; message?: string } | null;
	} = $props();

	// Answers given here, kept after the ask leaves the list so the thank-you stays in view.
	let answered = $state<Record<string, { ok: boolean; message: string }>>({});
	// Which answer is being saved for each ask, so only that button spins.
	let busy = $state<Record<string, 'yes' | 'no' | ''>>({});
	// Asks answered on this screen stay shown with the answer after the list reloads.
	let kept = $state<Record<string, MyRequest>>({});
	const shown = $derived.by(() => {
		const ids = new Set(requests.map((r) => r.id));
		return [...requests, ...Object.values(kept).filter((r) => !ids.has(r.id))];
	});
	$effect(() => {
		if (result?.request && result.message) {
			answered[result.request] = { ok: !!result.filled, message: result.message };
		}
	});

	const tone = (r: MyRequest) =>
		({ Sound: 'sound', ProPresenter: 'pp', Stream: 'stream', Camera: 'cam' })[r.job] as
			'sound' | 'pp' | 'stream' | 'cam';
	const left = (iso: string) => {
		const h = Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 3_600_000));
		return h >= 24 ? `${Math.round(h / 24)} days` : h <= 1 ? 'an hour' : `${h} hours`;
	};
</script>

{#if shown.length}
	<Card
		class="s-12"
		tone="sky"
		sem="cover-asks"
		title="Can you cover?"
		figure={shown.filter((r) => !answered[r.id]).length || undefined}
		pad="flush"
	>
		<ul class="asks">
			{#each shown as r (r.id)}
				{@const a = answered[r.id]}
				<li class="ask" in:rise>
					<div class="what">
						<p class="line">
							<strong>{r.askedBy}</strong> asked if you can do
							<Badge tone={tone(r)} dot>{r.job}</Badge>
							<Badge tone={r.service === 'Traditional' ? 'svcT' : 'svcC'}>{r.service}</Badge>
							on <strong>{longDate(r.date)}</strong>{#if r.special && r.note}&nbsp;({r.note}){/if}.
						</p>
						{#if !a}
							<p class="sub">
								Answer when you can. After {left(r.expiresAt)} it goes back to {r.askedBy}.
							</p>
						{/if}
					</div>
					{#if a}
						<p class="done" class:ok={a.ok} role="status" in:rise>
							{#if a.ok}<Icon name="check" size={22} stroke={2.6} />{/if}
							{a.message}
						</p>
					{:else}
						<form
							method="POST"
							action="/my?/answer"
							class="btns"
							use:busyEnhance={{
								update: false,
								before: ({ submitter }) => {
									busy[r.id] = submitter?.getAttribute('value') === 'yes' ? 'yes' : 'no';
									kept[r.id] = r;
								},
								after: async (res) => {
									const yes = busy[r.id] === 'yes';
									busy[r.id] = '';
									if (res.type === 'success' || res.type === 'failure') {
										const d = (res.data ?? {}) as { message?: string; filled?: boolean };
										answered[r.id] = {
											ok: res.type === 'success' && (yes ? !!d.filled : true),
											message: d.message ?? 'Saved.'
										};
										if (res.type === 'failure') await invalidate('rota:data');
									} else {
										answered[r.id] = {
											ok: false,
											message: 'Something went wrong. Please try again.'
										};
									}
								}
							}}
						>
							<input type="hidden" name="request" value={r.id} />
							<Button
								type="submit"
								name="answer"
								value="yes"
								size="lg"
								busy={busy[r.id] === 'yes'}
								disabled={!!busy[r.id]}
							>
								Yes, I can
							</Button>
							<Button
								type="submit"
								name="answer"
								value="no"
								variant="secondary"
								size="lg"
								busy={busy[r.id] === 'no'}
								disabled={!!busy[r.id]}
							>
								No, not this time
							</Button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	</Card>
{/if}

<style>
	.asks {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.ask {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
		padding: var(--s-5);
	}
	.ask + .ask {
		border-top: 1px solid var(--ln);
	}
	.what {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
		flex: 1 1 22rem;
	}
	.line {
		font-size: var(--t-base);
		line-height: var(--lh-read);
	}
	.sub {
		color: var(--ink2);
	}
	.btns {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.done {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.done.ok {
		color: var(--ok);
	}
	@media (max-width: 639.98px) {
		.btns {
			width: 100%;
			flex-direction: column;
		}
		.btns :global(.btn) {
			width: 100%;
		}
	}
</style>
