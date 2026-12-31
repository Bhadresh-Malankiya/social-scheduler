# posts.json

One post, or a list of posts. Files are found next to the JSON file. `node src/cli.mjs accounts` prints the account names. All posts are checked before anything is uploaded.

```json
[
  {
    "at": "2027-01-15T19:00:00+05:30",
    "text": "The caption",
    "media": [{ "file": "reel.mp4" }],
    "sound": { "mode": "mix", "file": "song.mp3", "start": 12, "volume": 80, "originalVolume": 40, "fade": true },
    "skipAfterHours": 6,
    "targets": [
      { "account": "ACCOUNT_INSTAGRAM_123", "type": "reel", "options": { "coverMs": 1500, "firstComment": "More at the link in bio" } },
      { "account": "ACCOUNT_YOUTUBE_UC123_AB12", "type": "video", "text": "Another description", "options": { "title": "The title", "privacy": "public" } }
    ]
  }
]
```

- `at` needs a time zone.
- `media`: `file`, or `url` with an https link and `kind` (`video` or `image`).
- `sound.mode`: `keep`, `mute`, `replace` or `mix`. Leave `sound` out to keep the video's own.
- `type`: Instagram `reel`, `photo`, `carousel`, `story`. Facebook `reel`, `photo`, `text`, `story`. YouTube `video`.
- `options`: the names are in `options` at the top of each file in [`src/platforms`](../src/platforms).
