# Security

## Report a hole

Use **Security, Report a vulnerability** on this repo, so it stays private until it is fixed. Please don't open an issue for it.

## How logins and posts are protected

- Logins are GitHub secrets, encrypted by `gh` before they leave the computer. A copy is in `~/.social-scheduler/accounts.json`, readable only by your user, for song search and reconnecting. The page never receives them.
- Profile pictures are fetched by your computer from the platform, kept in memory only, and never put in a repo.
- The page listens on `127.0.0.1` only. Each start makes a new key that every request needs, and requests for another host name are refused, so other websites open in your browser can't use it.
- Texts, videos and dates are in a private repo. The scheduler refuses a public one. The timer's token opens that one repo and nothing else.
- To hand a video to Instagram, the timer uses a signed link from GitHub that works for a short time. The file is never made public.
- The timer's log is public and shows post numbers only. Error texts go to the private repo, with tokens removed.
- Pull requests from other people run without secrets.
- There are no packages, and the one GitHub action is pinned to an exact version.

## What you should do

- Turn on two-factor sign-in at GitHub, Meta and Google.
- Give nobody write access to your fork: whoever can change its code can use its secrets.
- If a login may have leaked: remove the app at Meta or Google, make a new secret there, and connect again.
