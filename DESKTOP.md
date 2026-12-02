# Emberfall desktop (the "real game" you install once)

`desktop/` is a small Electron app around the game: a double-clickable `Emberfall.exe` with its own icon, a splash screen, full screen on F11, and **automatic updates**.

## Players
1. Unzip `Emberfall-Windows.zip` anywhere and double-click `Emberfall.exe` (make a desktop shortcut if you like).
2. That is all. Every time the game starts it asks the server which version is current; if it is newer it downloads it (a few seconds), then starts. While playing it checks every 5 minutes and offers "Restart now / Later" when a newer version is ready.
3. Windows says "Windows protected your PC" the first time because the program is not code-signed: **More info → Run anyway**. (Signing needs a paid certificate; the game works the same.)

## You (publishing an update)
1. Commit and push to `main`. Render rebuilds the server **and the game file it hands out** (`/emberfall.html`, fingerprint at `/version.json`).
2. Players get the new game by themselves on their next start (or the prompt while playing). They never download anything by hand, and the game file can never be a different version from the server (protocol mismatches cannot happen).
3. Only if you change `desktop/` itself (the window, the updater) do you need to give players a new zip: `cd desktop && npm i && node build.mjs`.

Details: the first start on a sleeping free Render server shows "Waking the server…" for up to a minute; if the server cannot be reached the app plays the last copy it saved (solo works offline). A download is checked against the server's SHA-256 fingerprint and only replaces the old copy when complete. Characters are saved on the server (online) or in the app's own storage (solo), which survives updates.

## Building the installers
```bash
cd desktop && npm i && node build.mjs     # → desktop/out/Emberfall-Windows.zip, Emberfall-Linux.zip
```
The Windows exe gets the game's icon and file properties without needing Wine. macOS is not built here (Apple requires a Mac and a signed app to open it without a warning).
Point it at another server with `EMBERFALL_SERVER=https://your.host node build.mjs`.
