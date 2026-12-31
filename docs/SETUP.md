# Setup, step by step

Run `npm start` first. Everything below is also on its **Setup** and **Accounts** screens; secrets are typed there and nowhere else.

## 1. Sign in to GitHub

`gh auth login -s workflow`. Choose GitHub.com, HTTPS, and sign in with the browser. The `workflow` part lets updates change the timer.

## 2. Your own copy

`gh repo fork Bhadresh-Malankiya/social-scheduler --clone`. Leave the fork public. Nothing private is ever put in it.

## 3. The private repo

Press **Make the private repo**. It is called `social-scheduler-data` and holds your texts, videos and dates. The scheduler refuses to use it if it is public.

## 4. The token for the timer

The timer runs in your public fork and needs a key to the private repo.

1. Open the link on the Setup screen. The name and the permission are filled in.
2. **Repository access**: Only select repositories, then pick `social-scheduler-data` and nothing else.
3. **Permissions**: Contents, Read and write.
4. **Generate token**, copy it, and paste it on the Setup screen.

It ends after a year. Make a new one then and paste it in the same place.

## 5. Accounts

### Instagram and Facebook

Before you start: in the Instagram app, switch to a professional account, and link it to your Facebook Page.

1. At [developers.facebook.com/apps](https://developers.facebook.com/apps) press **Create app**. Choose the use cases for managing a Page and for Instagram with Facebook login.
2. **App settings, Basic**: copy the App ID and App secret to the Accounts screen.
3. Open the [Graph API Explorer](https://developers.facebook.com/tools/explorer/), choose your app, and add these permissions: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `pages_manage_engagement`, `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments`.
4. **Generate access token**, and tick your Page and its Instagram account.
5. Paste the token on the Accounts screen and press **Connect**.
6. Set the app to **Live**. In development mode only you can see what it posts.

You don't need Meta's app review for accounts that you manage yourself. Meta may end an app's access after about 90 days; the page shows the date, and you connect again with a new token.

### YouTube

1. Make a project in the [Google Cloud console](https://console.cloud.google.com/projectcreate) and turn on the [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com).
2. In [Google Auth Platform](https://console.cloud.google.com/auth/overview) choose **External**, fill in the names, and add your own email as a test user.
3. **Audience**: press **Publish app**. In Testing, Google ends every login after 7 days. If the button is grey, fill in the home page, privacy policy and authorized domain under **Branding**; several people report that this helps. If it stays grey, you can still use it and connect again every 7 days.
4. **Clients**: create one of the kind **Desktop app**. Copy the client ID and secret to the Accounts screen.
5. Press **Connect a YouTube channel**. Google warns that the app is not verified. It is your own app: press **Advanced** and go on. Do this once for each channel.

## 6. The timer

GitHub leaves timers off in forks. Open the **Actions** tab of your fork and press the green button, then press **Turn on** on the Setup screen. **Run it now** starts it once, so you can see that it works.

## Putting the secrets in by hand

The page does this for you. If you prefer GitHub's own page: your fork, **Settings, Secrets and variables, Actions, New repository secret**.

| Name | Value |
| --- | --- |
| `DATA_REPO` | `your-name/social-scheduler-data` |
| `DATA_TOKEN` | the token from step 4 |
| `ACCOUNT_…` | one per account, made by the Accounts screen |

## When something is wrong

| You see | Do this |
| --- | --- |
| The timer is off, or late | Setup screen, step 6. If it is on and still late, GitHub is busy; the posts follow. |
| "needs to be connected again" | Accounts screen, connect the same account again. The waiting posts then go out by themselves. |
| "please check" | The connection broke at the moment of posting. Look at the account. If the post is not there, press **Post again**; if it is, press **Delete** to clear the line. |
| "the same text is already on this account" | It protects you from posting twice. **Post again** posts it anyway. |
| Instagram could not use the file | Export the video as mp4 (H.264, AAC), at most 300 MB and 15 minutes. |
| YouTube set the video to "private" | Your channel's own settings or an old Google project can do this. Change it in YouTube Studio. |
| gh can't see the repo | `gh auth status` shows which account is signed in. |

## Stop using it

Turn the timer off in the **Actions** tab, then delete the fork, the private repo and the folder `~/.social-scheduler`. At Meta and Google, delete the two apps you made.
