// src/context/GameContext.js
import React, { createContext, useContext, useReducer, useCallback, useRef, useEffect } from "react";
import nk, { OpCode } from "../services/nakama";
import toast from "react-hot-toast";

// ── State ─────────────────────────────────────────────────────────────────────
const init = {
  // Auth
  user:          null,
  authLoading:   true,

  // Match
  matchId:       null,
  matchStatus:   "idle",    // idle | waiting | playing | finished
  board:         Array(9).fill({ value: "" }),
  players:       [],
  currentTurn:   null,
  winner:        null,
  winLine:       null,
  moveCount:     0,
  rematchVotes:  [],
  timeRemaining: 30,

  // Derived for current user
  mySymbol:  null,
  isMyTurn:  false,

  // Lobby
  openMatches:      [],
  isMatchmaking:    false,
  matchmakerTicket: null,

  // Stats
  playerStats: null,
  leaderboard: [],
};

// ── Reducer ───────────────────────────────────────────────────────────────────
function reducer(state, action) {
  switch (action.type) {

    case "SET_USER":
      return { ...state, user: action.payload, authLoading: false };

    case "AUTH_LOADING_DONE":
      return { ...state, authLoading: false };

    case "JOIN_MATCH":
      return { ...state, matchId: action.payload, matchStatus: "waiting" };

    case "LEAVE_MATCH":
      return {
        ...state,
        matchId: null, matchStatus: "idle",
        board: Array(9).fill({ value: "" }),
        players: [], currentTurn: null, winner: null,
        winLine: null, moveCount: 0, rematchVotes: [],
        timeRemaining: 30, mySymbol: null, isMyTurn: false,
        isMatchmaking: false, matchmakerTicket: null,
      };

    case "GAME_STATE": {
      const gs      = action.payload;
      const userId  = state.user && state.user.userId;
      const me      = gs.players && gs.players.find(p => p.userId === userId);
      const mySymbol = me ? me.symbol : state.mySymbol;
      const isMyTurn = gs.currentTurn === userId;
      return {
        ...state,
        board:        gs.board        !== undefined ? gs.board        : state.board,
        players:      gs.players      !== undefined ? gs.players      : state.players,
        currentTurn:  gs.currentTurn  !== undefined ? gs.currentTurn  : state.currentTurn,
        winner:       gs.winner       !== undefined ? gs.winner       : state.winner,
        winLine:      gs.winLine      !== undefined ? gs.winLine      : state.winLine,
        moveCount:    gs.moveCount    !== undefined ? gs.moveCount    : state.moveCount,
        matchStatus:  gs.status       !== undefined ? gs.status       : state.matchStatus,
        rematchVotes: gs.rematchVotes !== undefined ? gs.rematchVotes : state.rematchVotes,
        mySymbol,
        isMyTurn,
      };
    }

    case "SET_TIMER":
      return { ...state, timeRemaining: action.payload };

    case "SET_OPEN_MATCHES":
      return { ...state, openMatches: action.payload };

    case "SET_MATCHMAKING":
      return { ...state, isMatchmaking: action.payload };

    case "SET_TICKET":
      return { ...state, matchmakerTicket: action.payload };

    case "SET_STATS":
      return { ...state, playerStats: action.payload };

    case "SET_LEADERBOARD":
      return { ...state, leaderboard: action.payload };

    default:
      return state;
  }
}

// ── Context ───────────────────────────────────────────────────────────────────
const Ctx = createContext(null);
export const useGame = () => useContext(Ctx);

// ── Provider ──────────────────────────────────────────────────────────────────
export function GameProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, init);
  // Keep a mutable ref so callbacks always read current state
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  const unsubsRef = useRef([]);

  const subscribe = useCallback((key, fn) => {
    const unsub = nk.on(key, fn);
    unsubsRef.current.push(unsub);
    return unsub;
  }, []);

  const unsubAll = useCallback(() => {
    unsubsRef.current.forEach(fn => fn());
    unsubsRef.current = [];
  }, []);

  // ── Setup global socket listeners ─────────────────────────────────────────
  const setupListeners = useCallback(() => {
    unsubAll();

    subscribe("disconnect", () => {
      toast.error("Disconnected from server");
    });

    // Full game state update
    subscribe(OpCode.GAME_STATE, (data) => {
      if (data) dispatch({ type: "GAME_STATE", payload: data });
    });

    // State on reconnect
    subscribe(OpCode.RECONNECT_STATE, (data) => {
      if (data) {
        dispatch({ type: "GAME_STATE", payload: data });
        toast.success("Reconnected to match!");
      }
    });

    // Move rejected
    subscribe(OpCode.MOVE_REJECTED, (data) => {
      toast.error("Move rejected: " + (data && data.reason ? data.reason : "Invalid move"));
    });

    // Game over
    subscribe(OpCode.GAME_OVER, (data) => {
      if (!data) return;
      if (data.isDraw) {
        toast("It's a draw! 🤝", { icon: "🎭", duration: 4000 });
      } else if (data.byTimeout) {
        toast.error(data.username + " wins by timeout! ⏰", { duration: 4000 });
      } else {
        toast.success(data.username + " (" + data.symbol + ") wins! 🎉", { duration: 4000 });
      }
    });

    // Timer
    subscribe(OpCode.TIMER_UPDATE, (data) => {
      if (data && data.remaining !== undefined) {
        dispatch({ type: "SET_TIMER", payload: data.remaining });
      }
    });

    // Opponent joined / left
    subscribe(OpCode.PLAYER_JOINED, (data) => {
      if (data && data.message) toast.success(data.message);
    });

    subscribe(OpCode.PLAYER_LEFT, (data) => {
      if (data && data.username) toast.error(data.username + " disconnected");
    });

    // Auto-matchmaking success
subscribe("matchmakermatched", async (matched) => {
    dispatch({ type: "SET_MATCHMAKING", payload: false });
    dispatch({ type: "SET_TICKET",      payload: null });
    try {
        const match = await nk.joinMatch(matched.matchId);  // matchId not match_id
        dispatch({ type: "JOIN_MATCH", payload: match.matchId });  // matchId not match_id
        toast.success("Match found! Game starting...");
    } catch (e) {
        toast.error("Failed to join matched game");
    }
});
  }, [subscribe, unsubAll]);

  // ── Auth ──────────────────────────────────────────────────────────────────
  const authenticate = useCallback(async (username) => {
    let deviceId = localStorage.getItem("nk_deviceId");
    if (!deviceId) {
      deviceId = "dev_" + Math.random().toString(36).substr(2, 14);
    }
    const session = await nk.authenticateDevice(deviceId, username);
    dispatch({
      type: "SET_USER",
      payload: { userId: session.user_id, username: session.username },
    });
    await nk.connectSocket();
    setupListeners();
    return session;
  }, [setupListeners]);

  const tryRestoreSession = useCallback(async () => {
    try {
      const session = await nk.restoreSession();
      if (session) {
        dispatch({
          type: "SET_USER",
          payload: { userId: session.user_id, username: session.username },
        });
        await nk.connectSocket();
        setupListeners();
      } else {
        dispatch({ type: "AUTH_LOADING_DONE" });
      }
    } catch (_) {
      dispatch({ type: "AUTH_LOADING_DONE" });
    }
  }, [setupListeners]);

  // ── Match actions ─────────────────────────────────────────────────────────
const createMatch = useCallback(async () => {
    const match = await nk.createMatch();
    dispatch({ type: "JOIN_MATCH", payload: match.match_id });
    return match;
}, []);

const joinMatch = useCallback(async (matchId) => {
    const match = await nk.joinMatch(matchId.trim());
    dispatch({ type: "JOIN_MATCH", payload: match.match_id });
    return match;
}, []);

  const leaveMatch = useCallback(async () => {
    await nk.leaveMatch();
    setupListeners(); // re-register so future matches work
    dispatch({ type: "LEAVE_MATCH" });
  }, [setupListeners]);

  const startMatchmaking = useCallback(async () => {
    dispatch({ type: "SET_MATCHMAKING", payload: true });
    try {
      const ticket = await nk.addMatchmaker();
      dispatch({ type: "SET_TICKET", payload: ticket.ticket });
      toast("Searching for opponent...", { icon: "🔍", duration: 60000 });
      return ticket;
    } catch (e) {
      dispatch({ type: "SET_MATCHMAKING", payload: false });
      toast.error("Matchmaking failed: " + (e.message || "Unknown error"));
      throw e;
    }
  }, []);

  const cancelMatchmaking = useCallback(async () => {
    const ticket = stateRef.current.matchmakerTicket;
    if (ticket) await nk.removeMatchmaker(ticket);
    dispatch({ type: "SET_MATCHMAKING", payload: false });
    dispatch({ type: "SET_TICKET",      payload: null });
    toast.dismiss();
    toast("Matchmaking cancelled");
  }, []);

  const makeMove = useCallback(async (position) => {
    await nk.sendMove(position);
  }, []);

  const requestRematch = useCallback(async () => {
    await nk.sendRematch();
  }, []);

  const refreshOpenMatches = useCallback(async () => {
    const matches = await nk.listMatches();
    dispatch({ type: "SET_OPEN_MATCHES", payload: matches });
  }, []);

  const loadStats = useCallback(async () => {
    try {
      const stats = await nk.rpc("get_player_stats");
      dispatch({ type: "SET_STATS", payload: stats });
    } catch (_) {}
  }, []);

  const loadLeaderboard = useCallback(async () => {
    try {
      const res = await nk.rpc("get_leaderboard");
      dispatch({ type: "SET_LEADERBOARD", payload: res ? res.leaderboard : [] });
    } catch (_) {}
  }, []);

  const value = {
    ...state,
    authenticate,
    tryRestoreSession,
    createMatch,
    joinMatch,
    leaveMatch,
    startMatchmaking,
    cancelMatchmaking,
    makeMove,
    requestRematch,
    refreshOpenMatches,
    loadStats,
    loadLeaderboard,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
