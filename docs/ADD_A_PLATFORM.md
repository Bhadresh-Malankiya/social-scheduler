# Add a platform

One file in `src/platforms`, one line in `src/platforms/index.mjs`. The page, the checks and the timer use it from there. `facebook.mjs` is a good example to copy.

| Part | What it is |
| --- | --- |
| `name` | Shown on the page |
| `types` | Kinds of post: label, how many files, which kinds |
| `options` | Extra settings. `kind` is `text`, `long`, `list`, `number`, `yesno`, `choice` or `file`; the page draws the field by itself |
| `check(...)` | Returns a list of what is wrong, in plain words |
| `find(cred, ...)` | Is this text already on the account? |
| `prepare(...)` | Uploads everything **without making it public**, and returns `{ handle, publish }` |
| `publish()` | The one call that makes it public. Returns `{ id, link }` |
| `recover(cred, { handle })` | After a crash: `{ live: true }`, `{ live: false }`, or `{ live: null }` if the platform can't say |
| `comment(...)` | Writes the first comment |

The rule that matters most: never answer `live: false` unless the platform itself says the post is not there. When in doubt answer `null`, and a person is asked. Otherwise something can be posted twice.

Mark errors with `auth: true` when the login has ended, and `retry: false` when trying again can't help.

You also need: a way to connect it in `src/server.mjs` and on the Accounts screen, a pretend version in `test/world.mjs`, and tests for a normal post, a broken connection while publishing, and an ended login.
