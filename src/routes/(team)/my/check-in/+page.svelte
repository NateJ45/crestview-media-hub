<script lang="ts">
	// Check-in (Form template with an aside): which service, how often, how to reach me, days I'm
	// away. The quarterly check-in. A refusal keeps what was typed (bind:, not
	// value=). The answers sit in three groups; the choices are aligned tiles and the days a
	// small calendar (DESIGN.md "Volunteer forms"). Beside the form: the picks so far, then what
	// sending does.
	import { serviceName } from '#lib/catalog.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { untrack } from 'svelte';
	import {
		ActionBar,
		Button,
		Card,
		EmptyState,
		Field,
		FieldGroup,
		FormLayout,
		PageHeader
	} from '#lib/components/ui/index.js';
	import StepRail from '#lib/components/ui/StepRail.svelte';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import ChoiceGroup from '#lib/components/ChoiceGroup.svelte';
	import AnswerList from '#lib/components/team/AnswerList.svelte';
	import DayTicks from '#lib/components/team/DayTicks.svelte';
	import { shortDate } from '#lib/team.js';
	import FormOutcome from '../FormOutcome.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const typed = untrack(() => (form && 'values' in form ? form.values : null));
	let services = $state(untrack(() => typed?.services ?? data.defaults.services));
	let often = $state(untrack(() => typed?.often ?? data.defaults.often));
	let contact = $state(untrack(() => typed?.contact ?? data.defaults.contact));
	let away = $state<string[]>(untrack(() => typed?.away ?? []));
	let later = $state(typed?.later ?? '');
	let phone = $state(typed?.phone ?? '');
	let note = $state(typed?.note ?? '');
	let busy = $state(false);

	const failed = $derived(form?.state ? { state: form.state, message: form.message ?? '' } : null);
	const sent = $derived(!!form && 'sent' in form);

	const serviceWords = (v: string) =>
		v === 'Both'
			? 'Both services'
			: v.includes('backup')
				? v.replace(
						/^(\w+), (\w+) backup$/,
						(_, a, b) => `${serviceName(a)}, with ${serviceName(b)} as a backup`
					)
				: `${serviceName(v)} service`;

	function toggleAway(d: string) {
		away = away.includes(d) ? away.filter((x) => x !== d) : [...away, d];
	}
	// What is about to be sent, in the person's own picks, beside the form.
	const awayWords = $derived(
		away.length
			? [...away]
					.sort()
					.slice(0, 4)
					.map((d) => shortDate(d))
					.join(', ') + (away.length > 4 ? ` and ${away.length - 4} more` : '')
			: 'None ticked'
	);
	const answers = $derived([
		{ label: 'Service', value: services ? serviceWords(services) : '' },
		{
			label: 'How often',
			value: data.often.find((o) => String(o.value) === often)?.label ?? ''
		},
		{ label: 'Reach me by', value: contact },
		...(data.hub ? [] : [{ label: 'Days away', value: awayWords }])
	]);
	// Creative-only while the hub keeps the Creative rota: the answers go to the Creative leaders
	// in the hub (no phone or away part: Mark away and the directory own those).
	const steps = $derived(
		data.hub
			? [
					'Your answers go to the Creative leaders in the hub.',
					'Away for a while? Tell a Creative leader, or say so in the note.',
					'Change your mind? Send this again any time. The newest answers win.'
				]
			: [
					'Your answers go onto the Roster, where the leaders plan from.',
					'The days you ticked are marked away, so nobody puts you on.',
					'Change your mind? Send this again any time. The newest answers win.'
				]
	);
</script>

<svelte:head><title>Check in · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<div class="head-col by-form-aside" style:--head-m="40rem">
		<PageHeader
			title="Check in"
			lede="A few quick answers so the leaders can plan the rota around you."
			back={{ href: '/my', label: 'My Sundays' }}
		/>
	</div>
	<div class="split-wrap">
		<div class="split form-aside">
			<div>
				<Card pad="lg" label="Check in">
					{#if sent}
						<EmptyState title="Thank you, that's saved" icon="check">
							{data.hub
								? 'The Creative leaders will see your answers in the hub.'
								: 'The leaders will see your answers on the Roster.'}
							{#snippet action()}
								<Button variant="secondary" href="/my">Back to My Sundays</Button>
							{/snippet}
						</EmptyState>
					{:else}
						<form
							id="check-in"
							method="POST"
							use:busyEnhance={{ busy: (b) => (busy = b), reset: false }}
						>
							<FormLayout>
								<FieldGroup label="Your Sundays">
									<ChoiceGroup legend="Which service can you help at?" cols={1}>
										{#each data.servicesChoices as o (o)}
											<ChoiceChip
												type="radio"
												name="services"
												value={o}
												label={serviceWords(o)}
												shape="tile"
												checked={services === o}
												onchange={() => (services = o)}
											/>
										{/each}
									</ChoiceGroup>

									<ChoiceGroup legend="How often can you help?" cols={2}>
										{#each data.often as o (o.value)}
											<ChoiceChip
												type="radio"
												name="often"
												value={String(o.value)}
												label={o.label}
												shape="tile"
												checked={often === String(o.value)}
												onchange={() => (often = String(o.value))}
											/>
										{/each}
									</ChoiceGroup>
								</FieldGroup>

								{#if !data.hub}<FieldGroup
										label="Days away"
										hint="Tick every day you can't serve. Leave them all free if there are none."
									>
										<DayTicks
											legend="The next Sundays and special services"
											name="away"
											days={data.dates}
											picked={away}
											ontoggle={toggleAway}
										/>
										<Field
											label="Any longer time away later on?"
											optional
											id="ci-later"
											name="later"
											maxlength={1000}
											autocomplete="off"
											hint="For example: away all of July"
											bind:value={later}
										/>
									</FieldGroup>{/if}

								<FieldGroup label="Reaching you">
									<ChoiceGroup legend="Best way to reach you" cols={3}>
										{#each data.contactChoices as o (o)}
											<ChoiceChip
												type="radio"
												name="contact"
												value={o}
												label={o}
												shape="tile"
												checked={contact === o}
												onchange={() => (contact = o)}
											/>
										{/each}
									</ChoiceGroup>
									{#if !data.hub}<Field
											label="Phone number"
											optional
											id="ci-phone"
											name="phone"
											type="tel"
											maxlength={40}
											autocomplete="tel"
											bind:value={phone}
										/>{/if}
									<Field
										label="Anything else we should know?"
										optional
										id="ci-note"
										name="note"
										type="textarea"
										rows={3}
										maxlength={1000}
										bind:value={note}
									/>
								</FieldGroup>

								{#if failed}
									<FormOutcome message={failed.message} />
								{/if}
								<!-- Without scripts there is no docked bar: the form keeps its own button. -->
								<p class="nojs"><Button type="submit" size="lg">Send to the rota</Button></p>
							</FormLayout>
						</form>
						<ActionBar
							desktop="inline"
							note={data.hub ? 'This goes to the Creative leaders.' : 'This goes to the rota.'}
							primary={{
								label: data.hub ? 'Send to the leaders' : 'Send to the rota',
								type: 'submit',
								form: 'check-in',
								busy
							}}
						/>
					{/if}
				</Card>
			</div>
			<aside class="split-sticky split-col" aria-label="Your answers and what happens next">
				{#if !sent}<AnswerList rows={answers} />{/if}
				<Card pad="lg">
					<StepRail title="What happens next" {steps} />
				</Card>
			</aside>
		</div>
	</div>
</div>
