// "Get involved": five steps from small to big. A step with no link yet tells
// people who to find on a Sunday instead (coordinators' first names only).

import { JOIN_FORM_URL } from '../team';
import { photos, type Photo } from './photos';

/** The join form's one home is JOIN_FORM_URL in team.ts. */
export const joinFormUrl = JOIN_FORM_URL;

export const coordinators = ['Nathan', 'Josh', 'Jess'];

export type InvolvedStep = {
	title: string;
	photoLabel: string;
	photo?: Photo;
	text: string;
	meta: string;
	link: { href: string; label: string } | null;
};

export const involvedSteps: InvolvedStep[] = [
	{
		title: 'Watch a Sunday from the booth',
		photoLabel: 'Photo: a visitor sitting in on the booth',
		photo: photos.visitor,
		text: 'Sit with the team for one service and see how it all fits together. No job and no pressure: just come and watch.',
		meta: 'One service, any Sunday you like',
		link: { href: '/try', label: 'Ask to watch a Sunday' }
	},
	{
		title: 'Try one job with someone beside you',
		photoLabel: 'Photo: two people at the sound desk',
		text: 'Pick Sound, ProPresenter, Stream or Camera and do it for real, with someone who knows it sitting right next to you.',
		meta: 'One Sunday, then you decide',
		link: { href: '/try', label: 'Try a Sunday' }
	},
	{
		title: 'Join the rota',
		photoLabel: 'Photo: the team after a service',
		text: 'Serve a few Sundays a quarter. You tell us the days you’re away, and an email reminds you before each of your Sundays. The join form takes about 3 minutes and adds you to the rota.',
		meta: 'A few Sundays a quarter, your choice',
		link: { href: joinFormUrl, label: 'Fill in the join form' }
	},
	{
		title: 'Help with a one-off',
		photoLabel: 'Photo: Christmas Eve from the balcony',
		photo: photos.christmasEve,
		text: 'Christmas Eve, Fall Fest and other big days need an extra pair of hands. Say yes to one and see how you like it.',
		meta: 'A single evening or event',
		link: null
	},
	{
		title: 'Give or lend gear',
		photoLabel: 'Photo: cables and a spare camera on a table',
		text: 'We keep a short wish list of gear. If you have something on it, or a skill like photography or video editing, we’d love to hear from you.',
		meta: 'Whenever suits you',
		link: null
	}
];

/** "Nathan, Josh or Jess" */
export function coordinatorList(names: string[] = coordinators): string {
	if (names.length <= 1) return names.join('');
	return names.slice(0, -1).join(', ') + ' or ' + names[names.length - 1];
}

/** Exclusive accordion: tapping the open row closes it, any other row opens alone. */
export function toggleOpen(open: number, tapped: number): number {
	return open === tapped ? -1 : tapped;
}

/** The three things everyone wants to know before saying yes, on every public page. */
export const joinFacts: { label: string; text: string }[] = [
	{
		label: 'What it is',
		text: 'Four jobs behind the screens and the live stream, with friendly people beside you.'
	},
	{
		label: 'Time it asks',
		text: 'A few Sundays a quarter, one service each time. You pick the Sundays.'
	},
	{
		label: 'How to start',
		text: 'Try one Sunday shadowing someone. Nothing to sign, and no pressure to come back.'
	}
];

/** Where "Try a Sunday" goes: the sign-up form (three fields, stored for the coordinators). */
export const tryHref = '/try';
