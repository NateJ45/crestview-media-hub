// Page tours for the worship band rota (docs/REFERENCE.md "Tours and tips"). Both are page tours,
// so they are only ever offered, never started by themselves, and the pages they point at answer
// 404 while the hub setting `bandRota` is off, so nothing is offered until it is on. A step whose
// target is not on screen is left out. No step asks for a press: the band pages write the rota.
import type { Tour } from '../types.js';

export const bandTours: Tour[] = [
	{
		id: 'band-welcome',
		version: 1,
		kind: 'page',
		name: 'Band: your Sundays',
		cap: 'band.read',
		routes: ['/worship-team/band'],
		steps: [
			{
				target: 'band-seat',
				title: 'Your Sundays',
				body: 'Each Sunday you are on the band is a card: the seat, when to arrive and who is with you.',
				place: 'bottom'
			},
			{
				target: 'band-answer',
				title: 'Say yes or no',
				body: 'Press "I\'ll be there", or "I can\'t make it" to tell the worship leader. You can take either back.',
				place: 'top'
			},
			{
				target: 'band-tab-me',
				title: 'Me',
				body: 'How often you can serve, away dates, and a short check-in every few months.',
				place: 'bottom'
			},
			{
				target: 'band-how',
				title: 'How it all works',
				body: 'Confirm, decline, offer, swap and check-in, one line each. The help cards are under it.',
				place: 'top'
			}
		]
	}
];
