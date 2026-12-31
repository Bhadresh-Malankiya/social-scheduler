# Setup, step by step

Run `npm start` first. Everything below is also on its **Setup** and **Accounts** screens; secrets are typed there and nowhere else.

![The Setup screen](images/setup.webp)

Every step on the screen says what a thing is, why it is needed, and has the link to the right page. The pictures here show a made-up pottery shop.

## 1. Sign in to GitHub

**What it is:** a free website that keeps files and can run small programs. It keeps your posts in a private place and sends them out on time.

1. [Make a free account](https://github.com/signup), if you have none.
2. Install the [GitHub tool gh](https://cli.github.com), [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org/en/download).
3. In the Terminal: `gh auth login -s workflow`. Choose GitHub.com, HTTPS, and sign in with the browser. The `workflow` part lets updates change the timer.

## 2. Your own copy

**What it is:** a fork, your own copy of this scheduler. Its timer works only for you.

`gh repo fork Bhadresh-Malankiya/social-scheduler --clone`, or [fork it in the browser](https://github.com/Bhadresh-Malankiya/social-scheduler/fork) and clone it. Leave the fork public. Nothing private is ever put in it.

## 3. The private repo

**What it is:** a folder at GitHub that only you can open. Your texts, videos and dates go in there.

Press **Make the private repo**. It is called `social-scheduler-data`. The scheduler refuses to use it if it is public.

## 4. The token for the timer

**What it is:** a key made of letters. The timer runs in your public fork, and this key opens the private repo for it, and nothing else.

1. Press **Make the token at GitHub** on the Setup screen, or open [GitHub's page for a new token](https://github.com/settings/personal-access-tokens/new).
2. **Repository access**: Only select repositories, then pick `social-scheduler-data` and nothing else.
3. **Permissions**: Contents, Read and write.
4. **Generate token**, copy it, and paste it on the Setup screen.

It ends after a year. Make a new one then and paste it in the same place. You can see and end your tokens [here](https://github.com/settings/personal-access-tokens).

## 5. Accounts

![Connected accounts and groups](images/accounts.webp)

Press **Connect an account** and choose the platform. The window goes through the steps below one at a time.

### Instagram and Facebook

You do this once for all your Pages.

**First, your Instagram.** Apps can post only to [professional accounts](https://help.instagram.com/138925576505882/) that are linked to a Facebook Page. [Switch to a professional account](https://help.instagram.com/2358103564437429), [make a Page](https://www.facebook.com/pages/create) if you have none, and [link the two](https://help.instagram.com/570895513091465).

**Then, your own app at Meta.** An "app" here is only a name and two keys. There is nothing to program or to publish.

![The step with the two keys of the app](images/meta-app.webp)

1. Open [Create app](https://developers.facebook.com/apps/creation/). The first time, Meta asks you to [register as a developer](https://developers.facebook.com/async/registration/). Choose the use cases for managing a Page and for Instagram with Facebook login. [Meta's guide](https://developers.facebook.com/documentation/pages-api/create-an-app).
2. Open [your app](https://developers.facebook.com/apps), then **App settings, Basic**. Copy the App ID and App secret to the window.

**Then, the access token.** A long key that says: this app may post to these Pages.

![The step with the permissions and the token](images/meta-token.webp)

1. Open the [Graph API Explorer](https://developers.facebook.com/tools/explorer/) ([guide](https://developers.facebook.com/docs/graph-api/guides/explorer/)) and choose your app.
2. Add these permissions: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `pages_manage_engagement`, `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments`.
3. **Generate access token**, and tick every Page and Instagram account you want to use.
4. Paste the token and press **Find my accounts**. Leave out the ones you don't want, and connect.
5. Set [your app](https://developers.facebook.com/apps) to **Live**. In development mode only you can see what it posts.

You don't need Meta's app review for accounts that you manage yourself. Meta may end an app's access after about 90 days; the page shows the date, and you connect again with a new token. To take access back: [Business integrations](https://www.facebook.com/settings?tab=business_tools).

### YouTube

You do steps 1 to 3 once. After that, every channel is one press.

1. **A project at Google:** a free folder that holds your own keys. [Make a project](https://console.cloud.google.com/projectcreate), and turn on the [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com) for it.
2. **Who may use it:** in [Google Auth Platform](https://console.cloud.google.com/auth/overview) press Get started, fill in the names, and choose **External**. Under [Audience](https://console.cloud.google.com/auth/audience) add your own email as a test user, then press **Publish app**. In Testing, Google ends every login after 7 days ([Google's page about it](https://support.google.com/cloud/answer/15549945)). If the button is grey, fill in the home page, privacy policy and authorized domain under [Branding](https://console.cloud.google.com/auth/branding); several people report that this helps. If it stays grey, you can still use it and connect again every 7 days.
3. **The two keys:** under [Clients](https://console.cloud.google.com/auth/clients) create one of the kind **Desktop app** ([guide](https://support.google.com/cloud/answer/15549257)). Copy the client ID and secret to the window. Google shows the secret only once.
4. **Sign in.** Google warns that the app is not verified. It is your own app: press **Advanced** and go on. Choose the channel itself, not only the email.

![Adding the next channel with the same Google app](images/youtube-next.webp)

**More channels:** you come back to this window after each one. Press **Connect the next channel** and choose another channel. The same Google app works for all of them. [See all your channels](https://www.youtube.com/channel_switcher). To take access back: [Google's connections page](https://myaccount.google.com/connections).

### Groups

On the Accounts screen press **New group**, give it a name and tick the accounts. When you write a post, one press on the group chooses all of them.

## 6. The timer

**What it is:** GitHub starts the scheduler every 15 minutes, looks for posts that are due, and sends them out.

GitHub leaves timers off in forks. Open the **Actions** tab of your fork and press the green button, then press **Turn on** on the Setup screen. **Run it now** starts it once, so you can see that it works.

## Putting the secrets in by hand

The page does this for you. If you prefer GitHub's own page: your fork, **Settings, Secrets and variables, Actions, New repository secret**.

| Name | Value |
| --- | --- |
| `DATA_REPO` | `your-name/social-scheduler-data` |
| `DATA_TOKEN` | the token from step 4 |
| `ACCOUNTS` | all logins together, written by the Accounts screen |

## When something is wrong

| You see | Do this |
| --- | --- |
| The timer is off, or late | Setup screen, step 6. If it is on and still late, GitHub is busy; the posts follow. |
| "needs to be connected again" | Accounts screen, connect the same account again. The waiting posts then go out by themselves. |
| "please check" | The connection broke at the moment of posting. Look at the account. If the post is not there, press **Post again**; if it is, press **Delete** to clear the line. |
| "the same text is already on this account" | It protects you from posting twice. **Post again** posts it anyway. |
| Instagram could not use the file | Export the video as mp4 (H.264, AAC), at most 300 MB and 15 minutes. |
| YouTube set the video to "private" | Your channel's own settings or an old Google project can do this. Change it in YouTube Studio. |
| A run at GitHub says "action required" | GitHub holds workflows that look risky until you approve them. Open the run in the Actions tab and press Approve. If it keeps happening, update the scheduler. |
| gh can't see the repo | `gh auth status` shows which account is signed in. |

## Stop using it

Turn the timer off in the **Actions** tab, then delete the fork, the private repo and the folder `~/.social-scheduler`. At Meta and Google, delete the two apps you made.
