// A first job's colour and icon, picked by a leader (docs/REFERENCE.md "Jobs"): the stem keeps
// meaning the job, its colour tokens follow the pick (jobColourCss), and every icon reader, the
// semantics and the email badge follow the job record.
import { afterEach, describe, expect, it } from 'vitest';
import {
	DEFAULT_CATALOG,
	DEFAULT_JOBS,
	jobColourCss,
	setCatalog,
	stemHue,
	stemIcon,
	type Job
} from '#lib/catalog.js';
import { sem } from '#lib/semantics.js';
import { jobIcon } from '#lib/content/jobs.js';
import { jobBadge } from '#lib/server/email-kit.js';

const withJobs = (change: Record<string, Partial<Job>>) =>
	DEFAULT_JOBS.map((j) => ({ ...j, ...(change[j.key] ?? {}) }));

afterEach(() => setCatalog(null));

describe('a first job’s colour and icon', () => {
	it('changes nothing while every first job wears its own', () => {
		expect(jobColourCss(DEFAULT_JOBS)).toBe('');
		expect(jobColourCss(undefined)).toBe('');
		expect(sem('job-cam').icon).toBe('video');
		expect(jobIcon.photo).toBe('camera');
		expect(jobBadge('cam')).toBe('job-cam');
		expect(jobBadge('sound')).toBe('job-sound');
	});

	it('points the stem’s tokens at the picked colour’s base copy, never at a stem', () => {
		const css = jobColourCss(withJobs({ camera: { hue: 'pp' }, pro: { hue: 'cam' } }));
		expect(css).toBe(
			'body>*{--pp:var(--base-cam);--ppbg:var(--base-cambg);--ppsolid:var(--base-camsolid);' +
				'--cam:var(--base-pp);--cambg:var(--base-ppbg);--camsolid:var(--base-ppsolid)}'
		);
	});

	it('ignores a colour outside the palette and jobs added in the hub', () => {
		const added: Job = { ...DEFAULT_JOBS[0], key: 'projector', hue: 'pp' };
		expect(jobColourCss([...withJobs({ camera: { hue: 'red' as Job['hue'] } }), added])).toBe('');
	});

	it('gives every icon reader and the email badge the picked look', () => {
		setCatalog({ ...DEFAULT_CATALOG, jobs: withJobs({ camera: { hue: 'pp', icon: 'music' } }) });
		expect(stemIcon('cam')).toBe('music');
		expect(stemHue('cam')).toBe('pp');
		expect(sem('job-cam').icon).toBe('music');
		expect(jobIcon.cam).toBe('music');
		expect(jobBadge('cam')).toBe('job-pp-music');
		// Its name and the other jobs are as they were.
		expect(sem('job-cam').label).toBe('Camera');
		expect(jobBadge('pp')).toBe('job-pp');
	});
});
