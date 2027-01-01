# The multiplayer server

One Node program (22 or newer) that keeps rooms in memory and talks WebSocket. No database, no accounts, no secrets.
Without it the whole game works, except for the Multiplayer button, which is then not shown.

## On your computer

    npm run server        # builds and starts it on port 8787
    npm run dev           # in a second terminal: the game on http://localhost:5180

In development the game looks for `ws://localhost:8787` by itself. To play against yourself, open the
second one in a private window or another browser: two windows of the same browser share one save, and the last one to
write wins.

## On the internet

Vercel only serves files, so the server needs a host that keeps a program running and allows WebSocket, for example Render,
Railway, Fly.io or any small computer with Node. It must be **one** instance: rooms live in its memory. A restart ends all rooms.

1. Host this repository as a Node web service.
   - Build: `npm ci --include=dev && npm run server:build`
   - Start: `npm run server:start`
   - Health check: `/health`

   Or build the image: `docker build -f server/Dockerfile -t memory-rickshaw-server .`
2. Give the server these settings:

   | Name | Meaning | Without it |
   | --- | --- | --- |
   | `PORT` | Port to listen on. Most hosts set it themselves. | 8787 |
   | `ALLOWED_ORIGINS` | Websites that may connect, with commas: `https://memoryrickshaw.vercel.app` | every website |
   | `TRUST_PROXY` | `1` when the host puts a proxy in front (nearly all do), so that limits count players and not the proxy | off |
   | `MAX_PLAYERS` | Most connections at once | 300 |
   | `MAX_PER_ADDRESS` | Most connections from one internet address | 12 |
3. In Vercel, add the environment variable `VITE_SERVER_URL` with the address of the server, beginning with `wss://`
   (not `ws://`: a secure page may not use it), and deploy again. It is a public address, not a secret.

## What it checks

It knows the same tracks and gates as the game. The game only sends where it is; the server decides how far somebody is, who is
home and who won. Too fast, a skipped gate or a jump: the player is put back to the last place that was possible. In a
derby the game says "I drove into them"; the server looks up where both really were and how fast, and works out the damage
itself. Drums and beams it checks on its own. It does not know
walls, so a changed game could drive through a house beside the track, but not faster and not past a gate. Money stays in the
player's browser, as in the rest of the game.
