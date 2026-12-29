# Video downloader

This is my own project to download videos without going to a weird page or using an API key. Just paste the link, or search the video on YouTube.

It works with YouTube, Kick, Instagram, TikTok, Twitch, X (Twitter) and [many more platforms](https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md).

## Installation

You need [Node.js](https://nodejs.org) 22 or newer and [ffmpeg](https://ffmpeg.org/download.html) (on Mac: `brew install ffmpeg`).

```
git clone https://github.com/kikf/Youtube-downloader.git
cd Youtube-downloader
npm install
```

The first time you run it, it downloads [yt-dlp](https://github.com/yt-dlp/yt-dlp), the tool that does the downloads.

## Usage

Open the menu:

```
node .
```

- **Download from a link**: paste one or more links from any platform. If the link is a profile or a playlist, you choose which videos you want (it shows the first 50).
- **Search a YouTube video**: write any title, choose the video and confirm.
- **Search on bulk**: the same, but you can choose several videos.
- **Settings**: video (mp4) or only audio (mp3), maximum quality, and the browser login to use.
- **Update yt-dlp**: platforms change often. If one stops working, try this first.

Or give the links directly, without the menu:

```
node . "https://www.tiktok.com/@user/video/123" "https://kick.com/user/clips/clip_123"
```

The videos are saved in the `videos` folder.

### Private or login-only videos

Some videos, mostly from Instagram, only open with an account. In **Settings** choose the browser where you are logged in and the program will use that session. It is off by default.

### Lives

If the link is a live stream, it records until the stream ends or you press Ctrl+C.

## Tests

```
npm test
```

Any suggestion or bug fix is welcome. This is a small project, so enjoy it :D

This project uses:

- [yt-dlp](https://github.com/yt-dlp/yt-dlp)
- [prompts](https://www.npmjs.com/package/prompts)
