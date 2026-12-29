# Webhooks

```bash
OPENFAL_WEBHOOK_URL=https://example.com/openfal OPENFAL_WEBHOOK_SECRET=change-me npm start
```

When a job succeeds, fails or is cancelled, OpenFal POSTs `{id, model, status, output, error, requestKey, createdAt, finishedAt}` to the URL. Result file URLs are relative to your OpenFal server.

With a secret set, check `OpenFal-Signature`, which is `sha256=` plus the HMAC-SHA256 of `<OpenFal-Timestamp>.<raw body>`. Reject old timestamps.

A delivery that does not get a 2xx answer is retried after 1, 5 and 30 seconds with the same `OpenFal-Delivery` id. Redirects are not followed.

A message that has not been accepted or given up on is kept in `data/webhooks/`, so stopping or restarting the server does not lose it. It is sent again at startup, to the URL configured then, with the same `OpenFal-Delivery` id and a new timestamp and signature. A receiver can therefore get one message twice: ignore ids you have already handled. With history enabled, a job interrupted by a restart is also reported, as failed.

Deleting a job, by hand or through retention, also drops its unsent messages.

After the last retry the message is dropped, so poll `GET /v1/jobs/:id` if you must not miss a result.
