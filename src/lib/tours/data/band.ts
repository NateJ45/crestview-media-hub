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
				target: 'band-tab-rota',
				title: 'Band rota',
				body: 'Who is on every seat for the next eight Sundays, by first name.',
				place: 'bottom'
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
	},
	{
		id: 'band-desk',
		version: 1,
		kind: 'page',
		name: 'Band: the leader desk',
		cap: 'band.manage',
		routes: ['/admin/worship/band'],
		steps: [
			{
				title: 'The band desk',
				body: 'Schedule fills the seats, People says who plays what, and Setup holds the usual band for each service.'
			},
			{
				target: 'band-schedule',
				title: 'The schedule',
				body: 'One row a Sunday, one column a seat. Press a seat to put someone in it, or to clear it.',
				place: 'top'
			},
			{
				target: 'band-off',
				title: 'Services with no band',
				body: 'A service the band does not play is listed here. "Needs a band" turns its seats on.',
				place: 'top'
			},
			{
				title: 'Setlists',
				body: 'Songs, keys and charts are on the Setlists tab in the Band area. Singers add their own key.'
			},
			{
				title: 'Sign-ups and answers',
				body: 'Declines, offers and swaps wait on My Sundays, and Needs you shows when one is waiting.'
			}
		]
	}
];
