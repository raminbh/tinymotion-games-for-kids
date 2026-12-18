# Security policy

TinyMotion runs on a family's own computer or phone and uses the camera and microphone. Please report security and privacy problems privately.

## Report a problem

Use GitHub's private reporting: open the [Security tab](https://github.com/raminbh/tinymotion-games-for-kids/security) and choose **Report a vulnerability**. Do not open a public issue.

Please include:

- What the problem is and what an attacker could do.
- The steps to reproduce it, and the browser and device you used.
- Which files or versions are affected, if you know.

You will get a reply when the maintainer has read the report. This is a spare-time project, so a fix can take some time. Please do not share details publicly before a fix is available.

## In scope

- Any network request from the game, or anything that sends camera frames, voice recordings or settings off the device.
- The local server (`serve.py`, `PLAY.bat`), for example access from other devices without `--lan`, or files served from outside `web/`.
- Unsafe handling of stored recordings or settings.
- Bundled third-party files that differ from their documented upstream source.

## Supported versions

Only the latest version on the `main` branch gets fixes.
