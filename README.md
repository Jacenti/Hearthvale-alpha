# Hearthvale

A small multiplayer 32-bit pixel RPG for you and your friends. This is **stage 1**: log in, walk around Hearthvale together, chat, and your position is saved.

## Run it

Needs Node.js 22.5 or newer (this PC has it).

```powershell
npm install
npm start
```

Then open http://localhost:8080 and press **Create account**.

Stop the server with `Ctrl+C`; it saves everyone first. Progress lives in `data/game.db`.

## One-click start

Double-click `start-hearthvale.cmd`. It opens two windows: the game server and the Cloudflare tunnel. The friend link appears in the tunnel window. Close both windows to take the game offline.

## Let friends join (Cloudflare Tunnel)

A Cloudflare Tunnel gives your game a normal `https://` web link. Friends just open it in their browser: they install nothing, and you don't touch your router. Only you install `cloudflared`, once.

The server listens on this PC only, so nobody can reach it except through the tunnel.

**Install cloudflared** (once):

```powershell
winget install --id Cloudflare.cloudflared
```

Then close and reopen the terminal.

**Quick link (free, no account):** start the game, then in a second terminal run:

```powershell
cloudflared tunnel --url http://localhost:8080
```

It prints a link like `https://some-random-words.trycloudflare.com`. Send that to your friends. The link changes every time you restart `cloudflared`, so send the new one each session.

**Permanent link (optional):** with a free Cloudflare account and a domain of your own (about $10 a year), you can make a named tunnel such as `https://play.yourdomain.com` that never changes. See Cloudflare's guide: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/

The world is online only while your PC is on and both the server and `cloudflared` are running. To play on your home network without the tunnel, start the server with `$env:HOST = "0.0.0.0"; npm start` (Windows will ask to allow network access: choose private networks).

## Test

```powershell
npm test
```

Starts a throwaway server on another port, connects two bot players, and checks login, walking, chat, saving and restarts. Your real save file is not touched.

## Project layout

| Path | What it is |
| --- | --- |
| `server/server.js` | Web server and WebSocket entry point |
| `server/world.js` | The live world: players, movement ticks, chat |
| `server/db.js` | Accounts (hashed passwords) and saved positions, in SQLite |
| `shared/map.js` | The Hearthvale map and pathfinding, used by both server and browser |
| `public/` | The game page: drawing (`render.js`), input and UI (`client.js`) |
| `tests/smoke.mjs` | Automated multiplayer check |

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | 8080 | Port the game listens on |
| `HOST` | 127.0.0.1 | Network address to listen on (this PC only; use 0.0.0.0 for your home network) |
| `DB_PATH` | data/game.db | Where accounts and progress are saved |
