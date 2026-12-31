<p align="center"><img src="site/icon.svg" width="84" alt=""></p>

# Social scheduler

Schedule posts for Instagram, Facebook and YouTube. Free, open source, and yours alone.

You plan posts on a page that runs on your own computer. GitHub posts them at the right minute, also when your computer is off. There is no monthly plan and no limit on how many posts you keep waiting.

**Run it on your own computer.** There is no website of ours to sign in to. Your logins, posts and videos stay on your computer and in your own GitHub. We have no server and keep nothing.

![The overview: next post, accounts and the week](docs/images/overview.webp)

## What it does

- **Instagram:** reels, photos, carousels and stories. Collaborators, tags, cover, trial reels, first comment, AI label, songs from Instagram's own music.
- **Facebook Pages:** reels, photos, text, links and stories.
- **YouTube:** videos and Shorts, with title, tags, category, playlist, thumbnail and visibility.
- **Sound:** keep it, mute it, put your own song in its place, or mix the two with your own volumes and starting point.
- **Many accounts** at once, with different text for each one if you like. All your YouTube channels work with one Google app; each one is one press.
- **Groups:** put accounts together once, then post to all of them with one press.
- **A week and a month to look at:** pull a post to another day to move it.
- **Add many:** drop 50 videos and they take the next free times by themselves.
- **Missed posts** go out on the next run, one after another. For things like New Year you can say "not after 3 hours".
- **Clear errors:** a post that did not go out is at the top with the reason. Post it again, change it, or delete it.
- **Never twice:** if the connection breaks while posting, it first asks the platform what happened.

## How it works

```
your computer            private repo (yours)         this repo, on GitHub
the page you plan on  →  texts, videos, dates     →   a timer every 15 minutes  →  Instagram, Facebook, YouTube
                                                      logins in GitHub secrets
```

The timer looks 16 minutes ahead and waits for the exact time, so posts are usually on the minute. When GitHub is very busy it can skip a run; those posts go out on the next one.

![Writing a post, with a preview for each account](docs/images/post.webp)

## Set it up

You need a computer with [Node.js 20 or newer](https://nodejs.org), [Git](https://git-scm.com), the [GitHub tool `gh`](https://cli.github.com) and a free GitHub account. It takes about 30 minutes, once.

```
gh auth login -s workflow
gh repo fork Bhadresh-Malankiya/social-scheduler --clone
cd social-scheduler
npm start
```

A page opens. Its **Setup** screen leads you through the rest, step by step. The same steps, with more detail and help for problems, are in [docs/SETUP.md](docs/SETUP.md).

### Or let Claude set it up

Paste this into [Claude Code](https://claude.com/claude-code) on your computer:

```
Set up https://github.com/Bhadresh-Malankiya/social-scheduler for me.

1. Check that Node.js 20+, git and gh are installed, and that gh is signed in with the "workflow" scope. If something is missing, tell me what to install and wait.
2. Fork the repo to my GitHub account and clone the fork. Read CLAUDE.md and docs/SETUP.md in it before you go on.
3. Run "npm test", then "npm start", and open the page it prints.
4. Go through the Setup screen with me, one step at a time. Tell me in simple words where to click, and wait until I say it is done.
5. Never ask me to paste a token, secret or password into this chat, and never read ~/.social-scheduler/accounts.json. I type those into the page myself.
6. At the end, help me schedule one test post, and check on GitHub that the timer ran.
```

## Where your data is

| What | Where | Who can see it |
| --- | --- | --- |
| Logins of your accounts | GitHub secrets of your fork, and `~/.social-scheduler` on your computer | Nobody can read GitHub secrets back, not even you. The file on your computer is readable by your user only. |
| Texts, videos and dates | Your private repo `social-scheduler-data` | Only you |
| Log of the timer | Your fork, public | Everyone. It shows only post numbers such as `post 3f2a1c → instagram: live`. |

The page itself opens only on your computer (`127.0.0.1`). There is no server of ours, no tracking, and not a single package from outside. More in [SECURITY.md](SECURITY.md).

## Update

Press **Look for a new version** on the Setup screen. It updates your copy, your fork on GitHub and the page. In the terminal the same is `npm start` stopped with Ctrl+C, then:

```
node src/cli.mjs update
npm start
```

Your posts, accounts and settings are not in this folder, so an update never touches them. The timer on GitHub uses the new version from its next run.

## Good to know

- Fork it, and leave the fork public. GitHub's timer is free in public repos; in a private one, every 15 minutes uses up more than the free minutes.
- GitHub turns timers off in public repos after 60 quiet days. The page warns you from day 40 and has a button for it.
- The platforms have their own limits: about 50 to 100 Instagram posts, 30 Facebook reels and 100 YouTube uploads a day.
- Instagram gives apps only part of its music, always from the start of the song. For anything else, mute the video and add the song in the Instagram app, or use a song you have the rights to.
- Instagram has to be a professional account linked to a Facebook Page. Personal profiles can't be posted to by any app.

## For scripts and AI assistants

```
node src/cli.mjs add --from posts.json
node src/cli.mjs list
node src/cli.mjs try 3f2a1c     # the platforms check this post; it is not published
```

The format is in [docs/POST_FORMAT.md](docs/POST_FORMAT.md).

## Contribute

New platforms, fixes and better wording are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains it from the first step, also if you have never done it.

MIT license. Made by [AscendXI](https://ascendxi.com).
