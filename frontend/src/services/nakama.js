// src/services/nakama.js
import { Client } from "@heroiclabs/nakama-js";

const HOST       = process.env.REACT_APP_NAKAMA_HOST       || "127.0.0.1";
const PORT       = process.env.REACT_APP_NAKAMA_PORT       || "7350";
const USE_SSL    = process.env.REACT_APP_NAKAMA_USE_SSL    === "true";
const SERVER_KEY = process.env.REACT_APP_NAKAMA_SERVER_KEY || "defaultkey";

// Op codes — must match backend main.ts exactly
export const OpCode = {
  GAME_STATE:      1,
  MOVE_REJECTED:   2,
  GAME_OVER:       3,
  TIMER_UPDATE:    4,
  PLAYER_JOINED:   5,
  PLAYER_LEFT:     6,
  RECONNECT_STATE: 7,
  MAKE_MOVE:       10,
  REQUEST_REMATCH: 11,
};

class NakamaService {
  constructor() {
    this.client   = new Client(SERVER_KEY, HOST, PORT, USE_SSL);
    this.session  = null;
    this.socket   = null;
    this.matchId  = null;
    this._handlers = {};
  }

  // ── Authentication ──────────────────────────────────────────────────────────
  async authenticateDevice(deviceId, username) {
    this.session = await this.client.authenticateDevice(deviceId, true, username);
    localStorage.setItem("nk_token",    this.session.token);
    localStorage.setItem("nk_refresh",  this.session.refresh_token);
    localStorage.setItem("nk_deviceId", deviceId);
    return this.session;
  }

  async restoreSession() {
    const token   = localStorage.getItem("nk_token");
    const refresh = localStorage.getItem("nk_refresh");
    if (!token) return null;
    try {
      let session = this.client.restoreSession(token, refresh);
      if (session.isexpired(Date.now() / 1000)) {
        session = await this.client.sessionRefresh(session);
        localStorage.setItem("nk_token",   session.token);
        localStorage.setItem("nk_refresh", session.refresh_token);
      }
      this.session = session;
      return session;
    } catch (_) {
      this.clearSession();
      return null;
    }
  }

  clearSession() {
    localStorage.removeItem("nk_token");
    localStorage.removeItem("nk_refresh");
    this.session = null;
  }

  // ── Socket ──────────────────────────────────────────────────────────────────
  async connectSocket() {
    if (this.socket) return this.socket;
    if (!this.session) throw new Error("Not authenticated");

    this.socket = this.client.createSocket(USE_SSL, false);

this.socket.onmatchdata = (msg) => {
  console.log("[Nakama] match data:", msg);
  const opCode  = msg.op_code;
  const payload = this._decode(msg.data);
  console.log("[Nakama] opCode:", opCode, "payload:", payload);
  const list    = this._handlers[String(opCode)] || [];
  list.forEach(fn => fn(payload, msg));
};

    this.socket.ondisconnect = (evt) => {
      this._trigger("disconnect", evt);
    };

    this.socket.onerror = (evt) => {
      this._trigger("error", evt);
    };

    this.socket.onmatchmakermatched = (matched) => {
      this._trigger("matchmakermatched", matched);
    };

    this.socket.onmatchpresence = (evt) => {
      this._trigger("presence", evt);
    };

    await this.socket.connect(this.session, true);
    return this.socket;
  }

  disconnectSocket() {
    if (this.socket) {
      try { this.socket.disconnect(true); } catch (_) {}
      this.socket  = null;
      this.matchId = null;
    }
  }

  // ── Match ───────────────────────────────────────────────────────────────────
async createMatch() {
    if (!this.socket) await this.connectSocket();
    const res    = await this.socket.createMatch();
    this.matchId = res.match_id || (res.match && res.match.match_id);
    return { match_id: this.matchId, matchId: this.matchId };
  }

  async joinMatch(matchId) {
    if (!this.socket) await this.connectSocket();
    const res    = await this.socket.joinMatch(matchId);
    this.matchId = res.match_id || (res.match && res.match.match_id);
    return { match_id: this.matchId, matchId: this.matchId };
  }

  async leaveMatch() {
    if (this.socket && this.matchId) {
      try { await this.socket.leaveMatch(this.matchId); } catch (_) {}
      this.matchId = null;
    }
  }

  // ── Matchmaking ─────────────────────────────────────────────────────────────
  async addMatchmaker() {
    if (!this.socket) await this.connectSocket();
    return this.socket.addMatchmaker("*", 2, 2, {}, {});
  }

  async removeMatchmaker(ticket) {
    if (!this.socket) return;
    try { await this.socket.removeMatchmaker(ticket); } catch (_) {}
  }

  // ── Game Actions ─────────────────────────────────────────────────────────────
  async sendMove(position) {
    return this._send(OpCode.MAKE_MOVE, { position });
  }

  async sendRematch() {
    return this._send(OpCode.REQUEST_REMATCH, {});
  }

  async _send(opCode, data) {
    if (!this.socket || !this.matchId) throw new Error("Not in a match");
    await this.socket.sendMatchState(this.matchId, opCode, JSON.stringify(data));
  }

  // ── List open matches ────────────────────────────────────────────────────────
  async listMatches() {
    if (!this.session) return [];
    try {
      const res = await this.client.listMatches(this.session, 10, true, undefined, 1, 1, undefined);
      return res.matches || [];
    } catch (_) { return []; }
  }

  // ── RPCs ─────────────────────────────────────────────────────────────────────
  async rpc(id, payload) {
    if (!this.session) return null;
    const res = await this.client.rpcGet(this.session, id, payload || "");
    return JSON.parse(res.payload || "null");
  }

  // ── Event system ─────────────────────────────────────────────────────────────
  on(key, fn) {
    const k = String(key);
    if (!this._handlers[k]) this._handlers[k] = [];
    this._handlers[k].push(fn);
    // Returns unsubscribe function
    return () => {
      this._handlers[k] = (this._handlers[k] || []).filter(h => h !== fn);
    };
  }

  off(key, fn) {
    const k = String(key);
    this._handlers[k] = (this._handlers[k] || []).filter(h => h !== fn);
  }

  _trigger(key, data) {
    (this._handlers[String(key)] || []).forEach(fn => fn(data));
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────
  _decode(data) {
    if (!data) return null;
    try {
      if (typeof data === "string") return JSON.parse(atob(data));
      if (data instanceof Uint8Array) return JSON.parse(new TextDecoder().decode(data));
      return data;
    } catch (e) {
      console.warn("[Nakama] decode error:", e);
      return null;
    }
  }

  getUserId()   { return this.session ? this.session.user_id  : null; }
  getUsername() { return this.session ? this.session.username  : null; }
  getMatchId()  { return this.matchId; }
}

// Singleton — one connection per browser tab
const nk = new NakamaService();
export default nk;
