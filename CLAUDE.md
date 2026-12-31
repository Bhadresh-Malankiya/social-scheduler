# For AI assistants working here

Read README.md, then docs/SETUP.md (helping someone set up) or CONTRIBUTING.md (changing code).

## Never

- Ask a person for a token, secret or password in the chat, or read or print `~/.social-scheduler/accounts.json`. They type secrets into the page.
- Post, delete or change anything on a real account without the person's clear yes for that post.
- Put posts, media, names of people's accounts or keys into this public repo.
- Add a package.

## Map

- `src/run.mjs`: the poster that GitHub starts. Marks a post `publishing` before it becomes public, and asks the platform after a crash.
- `src/platforms/`: one file per platform. `src/posts.mjs`: the shape of a post and its checks.
- `src/github.mjs`: the private repo as a database. Every write is one commit on top of the version that was read.
- `src/server.mjs`, `site/`: the page, on this computer only (`ui.js` controls, `connect.js` accounts and their steps, `compose.js` writing, `app.js` the rest). `src/media.mjs`: sound and pictures with ffmpeg.
- `test/world.mjs`: pretend GitHub, Meta and Google.

## Commands

`npm start`, `npm test`, `npm run check`, `node src/cli.mjs list | accounts | add --from posts.json | try ID | post stop ID | update`.

To schedule posts for someone: write a posts.json (docs/POST_FORMAT.md), show them the texts and times, then `add` after their yes.

Pictures for the docs: only from the pretend world, never from a real account.
