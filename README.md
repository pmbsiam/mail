# Socializor Mail

Mail for `name@socializor.xyz`. The app host is `mail.socializor.xyz`.

Sign in with Google or X, claim a name (`xyz123@socializor.xyz`), then use the inbox like a normal mailbox: folders, search, labels, drafts, attachments, snooze, mute, block, and away replies.

## Routes

| Route | What happens |
| --- | --- |
| You → you | Delivered in this app. |
| You → another `@socializor.xyz` address | Delivered in this app, live. |
| You → Gmail or any other inbox | Sent from your `@socializor.xyz` address through Resend or SMTP. |
| Someone else → you | Their letter is posted to `POST /api/mail/inbound` and lands in your inbox. |

`@genzmail.com` is not used.

## Mail host

The app does not store provider secrets in the repo. Set these on the host (Google AI Studio, Vercel, or the process environment):

- `RESEND_API_KEY` — preferred for mail out of `socializor.xyz`. The From address is the sender’s `name@socializor.xyz`, so the domain must be verified in Resend.
- Or `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, and optional `SMTP_PORT` (default `587`, `465` is implicit TLS).
- `INBOUND_MAIL_SECRET` — shared secret for incoming mail. Callers send `x-socializor-secret` with that value.

Inbound body:

```json
{ "from": "person@gmail.com", "to": ["xyz123@socializor.xyz"], "subject": "Hello", "text": "Hi" }
```

Point `socializor.xyz` MX at the provider that verifies the webhook secret and posts to `https://mail.socializor.xyz/api/mail/inbound`. Add the SPF and DKIM records that provider gives you. Without those records, Gmail will reject or spam mail from this domain.

## Google AI Studio

Import this repository with **Import from GitHub** in Build mode. The source, routes, and migrations are the app. Do not commit `node_modules`.

## Scripts

`npm run dev` serves the app. `npm run build` and `npm run typecheck` check it.
