// One file to POST /music-file with its progress. XMLHttpRequest, because `fetch` cannot say how far
// an upload has got, and a voice memo on a phone's connection takes a while.
export interface UploadFields {
	date: string;
	serviceId: string;
	service: string;
	itemId: string;
	label: string;
	part: string;
	songKey: string;
	name: string;
}

export function uploadMusic(
	file: File,
	fields: UploadFields,
	onprogress: (share: number) => void
): Promise<{ ok: true } | { ok: false; message: string }> {
	return new Promise((resolve) => {
		const x = new XMLHttpRequest();
		const no = (message: string) => resolve({ ok: false, message });
		x.open('POST', '/music-file');
		x.setRequestHeader('content-type', 'application/octet-stream');
		x.setRequestHeader('x-music', encodeURIComponent(JSON.stringify(fields)));
		x.upload.onprogress = (e) => {
			if (e.lengthComputable) onprogress(e.loaded / e.total);
		};
		x.onerror = () => no('That did not go up. Check your connection and try again.');
		x.onload = () => {
			let r: { id?: string; message?: string } = {};
			try {
				r = JSON.parse(x.responseText) as typeof r;
			} catch {
				// Not the route's own answer: a sign-in page, or an error page.
			}
			if (x.status === 200 && r.id) resolve({ ok: true });
			else no(r.message ?? 'That did not go up. Reload the page and try again.');
		};
		x.send(file);
	});
}
