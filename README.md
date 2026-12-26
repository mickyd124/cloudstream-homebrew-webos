# CloudStream TV — webOS Homebrew

An independent, remote-friendly streaming media client for LG webOS TV. Version 1.0.0.

**This is not an official reCloudStream port.** The original Android CloudStream app and its APK/DEX-based `.cs3` extensions do not execute on webOS. This project implements a separate webOS media client with user-supplied direct links, M3U playlists and open JSON media catalogs. It contains no third-party source scrapers, bundled streaming providers or media. Use only sources you own or have permission to access.

## Install from Homebrew Channel

Open Homebrew Channel on your LG TV. In **Settings → Repositories → Add repository**, enter:

```
https://raw.githubusercontent.com/mickyd124/cloudstream-homebrew-webos/main/repo.json
```

Refresh the app list, select **CloudStream TV**, and install. Menu wording and custom repository support depend on the installed Homebrew Channel version.

If your version does not accept custom repositories, [download the IPK](https://raw.githubusercontent.com/mickyd124/cloudstream-homebrew-webos/main/dist/com.mickyd124.cloudstream.webos_1.0.0_all.ipk) and use [webOS Dev Manager](https://github.com/webosbrew/dev-manager-desktop) or the LG webOS CLI with a configured TV device:

```sh
ares-install -d my-tv dist/com.mickyd124.cloudstream.webos_1.0.0_all.ipk
ares-launch -d my-tv com.mickyd124.cloudstream.webos
```

The app does not require a privileged system service or root itself. Your installation method may require a rooted TV or LG Developer Mode.

## Use the app

- **Home:** continue watching and recently added media.
- **Library:** search and filter your sources by category.
- **Favourites:** save videos and streams.
- **Sources:** add direct HTTP(S) media (for example MP4 or HLS), import an M3U playlist or JSON catalog, paste source data, refresh catalogs, and remove sources.
- **Player:** play, pause, skip 10 seconds, restart, resume, and switch supplied WebVTT subtitles. The player controls fade while playing.
- **Remote:** arrow keys, OK, Back, and standard media keys. Magic Remote pointer and keyboard are also supported.

TV codecs and HLS compatibility depend on webOS version and model. No app can add missing hardware codecs by simply changing its package. Catalog servers must allow cross-origin requests; streams must be directly accessible by the TV and must not require unsupported custom headers or DRM.

## webOS catalog format

Serve a JSON document with HTTP(S) URLs or URLs relative to the catalog URL:

```json
{
  "schema": "cloudstream-webos/v1",
  "title": "My home media",
  "items": [
    {
      "title": "My video",
      "url": "https://example.com/media/video.mp4",
      "category": "Home videos",
      "description": "Optional description",
      "poster": "https://example.com/media/poster.jpg",
      "subtitles": [
        {"label": "English", "lang": "en", "url": "https://example.com/media/video.vtt"}
      ]
    }
  ]
}
```

Replace example addresses with your own. Each imported catalog supports up to 500 unique items and 1 MB of catalog text. Pasted catalogs need absolute media URLs. HLS media URLs can be entered directly or listed as catalog items; an HLS master playlist is not treated as a channel list.

## Optional LAN companion

Use the included read-only Python companion to stream compatible video files directly from a selected media folder on Linux, Windows or macOS (Python 3.10+). It serves byte ranges for seeking; it does not transcode or upload files.

```sh
python3 companion/serve.py "/path/to/my/videos" --bind 0.0.0.0 --port 8787
```

On Windows, use `py companion/serve.py "C:\Videos" --bind 0.0.0.0 --port 8787`.

Replace the printed `<COMPUTER-LAN-IP>` with your actual computer LAN IP, and add the full tokenized catalog URL to the TV's Sources screen. Keep the access URL private and use only on a trusted LAN. The token changes every time the companion restarts. Do not expose this service directly to the internet. Firewall rules must permit the TV to reach the selected port. Default binding is loopback; use a LAN interface only when you want to share.

## Build and test

No web development dependencies are required for the app. Build the IPK, icons, repository and SHA-256 manifest using Python:

```sh
python3 tools/build.py
node --check app/app.js
node tests/core.test.js
python3 tests/package_test.py
python3 tests/companion_test.py
```

You can also use LG's `ares-package app` for standalone packaging. For Homebrew updates, increment `app/appinfo.json` and the visible app version, then regenerate the IPK and repository index together.

Optional browser interaction test (requires Playwright and a working Chromium install):

```sh
npm install --no-save playwright
npx playwright install chromium
node tests/browser.test.js
```

Test storage persistence, loading a catalog, search, favourites and opening/closing the player. On a real TV, additionally verify installation, remote navigation, native MP4/HLS playback, subtitle compatibility, seeking and resume on your specific model. Initial build has not been tested on a physical LG TV.

## Project layout

- `app/`: standalone TV web application and launcher icons.
- `companion/`: optional local video catalog server.
- `dist/`: installable IPK and application manifest.
- `repo.json`: Homebrew Channel custom repository.
- `tools/`: deterministic IPK builder.
- `tests/`: tests for catalog parsing, package layout, companion and browser interaction.
