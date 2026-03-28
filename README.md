# 🎮 TicTacToe Multiplayer
**Production-ready · Server-authoritative · Real-time via WebSocket**

React frontend + Nakama game server + PostgreSQL

---

## 📁 Project Structure

```
tictactoe/
├── backend/
│   ├── nakama-modules/
│   │   ├── @types/
│   │   │   └── nakama-runtime/
│   │   │       └── index.d.ts   ← Bundled type defs (no npm needed)
│   │   ├── main.ts              ← All game logic (TypeScript)
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── webpack.config.js
│   └── data/
│       └── config.yml           ← Nakama server config
├── frontend/
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── components/
│   │   │   ├── LoginPage.js
│   │   │   ├── Lobby.js
│   │   │   └── GameBoard.js
│   │   ├── context/
│   │   │   └── GameContext.js
│   │   ├── services/
│   │   │   └── nakama.js
│   │   ├── styles/
│   │   │   └── app.css
│   │   ├── App.js
│   │   └── index.js
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── .env
└── docker-compose.yml
```

---

## ⚙️ Prerequisites

| Tool | Install |
|------|---------|
| Docker Desktop | https://docs.docker.com/get-docker/ |
| Node.js ≥ 18 | https://nodejs.org |

---

## 🚀 Setup (Run These Commands In Order)

### Step 1 — Build the backend module

```bash
cd backend/nakama-modules
npm install
npx webpack --config webpack.config.js
cd ../..
```

You will see:
```
asset main.js 26 KiB [emitted]
webpack compiled successfully
```

The file `backend/nakama-modules/build/main.js` is now created.

### Step 2 — Start Nakama + PostgreSQL

```bash
docker-compose up -d
```

Wait ~30 seconds, then verify Nakama is ready:

```bash
curl http://localhost:7350/
# Should return: {}
```

### Step 3 — Install and start the frontend

```bash
cd frontend
npm install
npm start
```

Browser opens at **http://localhost:3000**

---

## 🎮 How to Test Multiplayer

1. Open **http://localhost:3000** in a normal browser window → enter username `Player1`
2. Open **http://localhost:3000** in an **Incognito / Private** window → enter username `Player2`

**Option A — Quick Match (auto matchmaking):**
- Click **"Find Opponent"** in both windows within 30 seconds
- They are automatically paired

**Option B — Private Room:**
- In Player1's window: click **"Create Room"**
- Copy the Room ID from the waiting screen
- In Player2's window: paste the ID into **"Join by Room ID"** → click Join
- Game starts immediately

---

## 🔗 Service URLs

| Service | URL | Login |
|---------|-----|-------|
| React App | http://localhost:3000 | — |
| Nakama API | http://localhost:7350 | — |
| Nakama Console | http://localhost:7351 | admin / adminpassword |

The **Nakama Console** lets you inspect live matches, storage objects, and leaderboard records.

---

## 🧪 Testing Checklist

| Test | How |
|------|-----|
| Real-time move sync | Move in Tab 1 → appears instantly in Tab 2 |
| Invalid move rejection | Click an occupied cell → toast error appears |
| Wrong turn rejection | Try clicking when it's not your turn → toast error |
| Turn timer | Wait 30s without moving → server forfeits your turn |
| Disconnect notification | Close one tab → other tab shows "disconnected" |
| Reconnect | Reopen closed tab → state is fully restored |
| Rematch | Both players click Rematch → symbols swap, game resets |
| Leaderboard | Play a full game → open Leaderboard tab to see scores |

---

## 🏗️ Architecture

```
Browser                     Nakama Server              PostgreSQL
  │                               │                        │
  │── WebSocket connect ─────────▶│                        │
  │                               │                        │
  │── MAKE_MOVE (opcode 10) ─────▶│                        │
  │                               │ Validate move           │
  │                               │ Update board state      │
  │                               │ Check win/draw          │
  │                               │◀── write stats ────────▶│
  │◀── GAME_STATE (opcode 1) ─────│                        │
  │◀── GAME_OVER (opcode 3) ──────│                        │
```

### Op Codes

| Code | Direction | Description |
|------|-----------|-------------|
| 1 | Server→Client | Full game state broadcast |
| 2 | Server→Client | Move rejected (with reason) |
| 3 | Server→Client | Game over |
| 4 | Server→Client | Timer countdown (every second) |
| 5 | Server→Client | Opponent joined |
| 6 | Server→Client | Opponent disconnected |
| 7 | Server→Client | Full state on reconnect |
| 10 | Client→Server | Make a move (position 0–8) |
| 11 | Client→Server | Vote for rematch |

### Board Positions

```
0 │ 1 │ 2
──┼───┼──
3 │ 4 │ 5
──┼───┼──
6 │ 7 │ 8
```

---

## ☁️ Deployment on DigitalOcean

### 1. Create a Droplet

```bash
# $12/month, 2 vCPU, 2 GB RAM, Ubuntu 22.04
```

Via the DigitalOcean dashboard, or using `doctl`:
```bash
doctl compute droplet create tictactoe \
  --image ubuntu-22-04-x64 \
  --size s-2vcpu-2gb \
  --region nyc1
```

### 2. Install Docker on the Droplet

```bash
ssh root@YOUR_DROPLET_IP

apt update && apt upgrade -y
apt install -y docker.io docker-compose curl git nodejs npm
systemctl enable docker && systemctl start docker
```

### 3. Deploy

```bash
git clone https://github.com/ayush123-bit/tictactoe-multiplayer.git
cd tictactoe-multiplayer

# Build backend
cd backend/nakama-modules && npm install && npx webpack --config webpack.config.js && cd ../..

# Update frontend .env
echo "REACT_APP_NAKAMA_HOST=YOUR_DROPLET_IP" > frontend/.env
echo "REACT_APP_NAKAMA_PORT=7350"           >> frontend/.env
echo "REACT_APP_NAKAMA_USE_SSL=false"       >> frontend/.env
echo "REACT_APP_NAKAMA_SERVER_KEY=defaultkey" >> frontend/.env

# Start everything
docker-compose up -d
```

### 4. Deploy Frontend to Vercel

```bash
cd frontend
npm install -g vercel
vercel

# Set these environment variables in Vercel dashboard:
# REACT_APP_NAKAMA_HOST     = your-droplet-ip
# REACT_APP_NAKAMA_PORT     = 7350
# REACT_APP_NAKAMA_USE_SSL  = false
# REACT_APP_NAKAMA_SERVER_KEY = defaultkey
```

---

## 🔐 Production Security

Before going live, change these in `backend/data/config.yml`:

```yaml
console:
  password: "YOUR_STRONG_PASSWORD"
session:
  encryption_key: "YOUR_32_CHAR_SECRET_KEY_HERE!!!!"
runtime:
  http_key: "YOUR_HTTP_KEY"
```

And in `docker-compose.yml`:
```yaml
POSTGRES_PASSWORD: YOUR_STRONG_DB_PASSWORD
```

---

## 🐛 Troubleshooting

**`npm install` fails for backend?**
The `@types/nakama-runtime` folder is bundled locally — no npm package needed. Just run `npm install` (only installs typescript, webpack, ts-loader).

**Frontend shows "Connecting to server…" forever?**
- Confirm Nakama is running: `curl http://localhost:7350/`
- Check `frontend/.env` has `REACT_APP_NAKAMA_HOST=127.0.0.1`
- View logs: `docker-compose logs nakama`

**Module not loaded on Nakama start?**
- Rebuild: `cd backend/nakama-modules && npx webpack --config webpack.config.js`
- Restart Nakama: `docker-compose restart nakama`
- Check logs: `docker-compose logs nakama | grep TTT`

**Matchmaking never finds a match?**
- Both players must click Find Opponent within the matchmaker interval (~15s)
- Check Nakama logs for `[TTT] Matchmaker matched`

---

## 📦 GitHub Submission Checklist

- [ ] Repo is **public**
- [ ] `.gitignore` excludes `node_modules/`, `build/`, `.env`
- [ ] `README.md` is complete
- [ ] All source files committed
- [ ] Live Nakama server URL documented
- [ ] Live frontend URL (Vercel/Netlify) documented

### Google Drive Submission

Create a folder containing:
- `links.txt` — GitHub repo URL + live app URL
- Screenshots: login screen, lobby, game in progress, game over, leaderboard
- (Optional) screen recording of 2-player game

---

## ✅ Features

| Feature | Status |
|---------|--------|
| Server-authoritative game logic | ✅ |
| Move validation & cheat prevention | ✅ |
| Win / draw detection (all 8 lines) | ✅ |
| Real-time WebSocket state sync | ✅ |
| Auto matchmaking | ✅ |
| Private room (create + join by ID) | ✅ |
| List open rooms | ✅ |
| Player disconnect handling | ✅ |
| Reconnect with full state restore | ✅ |
| 30-second turn timer (server-enforced) | ✅ |
| Turn timeout auto-forfeit | ✅ |
| Rematch system (symbol swap) | ✅ |
| Leaderboard (wins/losses/draws) | ✅ |
| Persistent stats per player | ✅ |
| Mobile-responsive UI | ✅ |
| Animated X/O symbols | ✅ |
| Docker Compose setup | ✅ |
| Production Dockerfile | ✅ |
