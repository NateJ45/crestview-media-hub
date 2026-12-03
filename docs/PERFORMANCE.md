# Performance

How fast the hub is, how to measure it, and the budgets it keeps.

## Reading Server-Timing

Every response the Worker renders carries a `Server-Timing` header
(`src/lib/server/timing.ts`, set in `hooks.server.ts`):

```
server-timing: db;dur=41;desc="7 queries", total;dur=63
```

- `db`: time spent waiting on D1 and how many D1 calls the request made (a `batch` counts once).
- `total`: the whole request inside the Worker, from the hook to the response.

Open DevTools, Network, pick the document or its `__data.json`, Timing tab. Or from a console:
`(await fetch(location.pathname, { cache: 'no-store' })).headers.get('server-timing')`.

Counts and times only: no SQL, values, person or query string is ever in the header or the log.

## Logs

Workers Logs is on (`observability` in `wrangler.jsonc`). The hook logs two kinds of line:

- `{"slow": "<route id>", "method", "ms", "queries", "dbMs"}` for a request over 1 second.
- `{"error": "<route id>", "status", "message"}` for a crash or a 500 and up.

Read them in the Cloudflare dashboard: Workers, `crestview-media-hub`, Logs.

## Budgets

- Server time under 400 ms for any page, public or signed in, on a warm Worker.
- No D1 call inside a loop over items: fetch the set in one query (`IN (...)`) or run the
  calls together with `Promise.all`. D1 is a network round trip from the Worker, so ten
  sequential calls cost ten round trips.
