// Text values in calendar files (RFC 5545 s3.3.11): a backslash, comma and semicolon get a
// backslash, and any line break becomes the two characters \n, so a value can never start a
// new line (and with it a new property) in the file.
export const icsText = (v: string): string =>
	v.replace(/([,;\\])/g, '\\$1').replace(/\r\n|\r|\n/g, '\\n');
