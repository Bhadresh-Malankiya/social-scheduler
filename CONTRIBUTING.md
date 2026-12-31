# How to contribute

Thank you for helping. You don't have to write code: a clear report of a problem or a better sentence in the docs counts too.

## Report a problem or an idea

Open an [issue](https://github.com/Bhadresh-Malankiya/social-scheduler/issues/new/choose). **Never paste a token, a secret, or your `~/.social-scheduler` folder.** If you found a way to get at someone's logins, don't open an issue; see [SECURITY.md](SECURITY.md).

## Change something

1. Press **Fork** on GitHub, then:
   ```
   gh repo fork Bhadresh-Malankiya/social-scheduler --clone
   cd social-scheduler
   git switch -c my-change
   ```
2. Make the change. `npm start` shows the page; stop and start it again after changing files in `src`, and reload the page after changing files in `site`.
3. Check it. Both have to pass:
   ```
   npm run check
   npm test
   ```
   The tests use a pretend GitHub, Meta and Google on your computer. They never post anything real and need no account. The sound tests need `ffmpeg`.
4. Send it:
   ```
   git commit -am "Say what changed"
   git push -u origin my-change
   gh pr create
   ```

The tests run on every pull request, without access to any secret. A person reads each change before it is merged.

If you use an AI assistant, let it read [CLAUDE.md](CLAUDE.md) first.

## What we keep to

- **No packages.** Every package could read people's logins. Node.js has what we need.
- **Never post twice.** A change to `src/run.mjs` or a platform needs a test for what happens when the connection breaks at that point.
- **The log is public.** It may show post numbers, never texts, links, names or tokens.
- **Old posts keep working.** If the shape of a saved post changes, raise `VERSION` in `src/posts.mjs` and lift old posts in `upgrade()`.
- **Plain words** on the page and in errors: what happened, and what to do now.
- One change per pull request.

Good first ones: Threads, LinkedIn, Pinterest, Telegram or Bluesky ([how to add a platform](docs/ADD_A_PLATFORM.md)), and the page in other languages.
