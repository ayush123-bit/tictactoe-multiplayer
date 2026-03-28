// =============================================================================
// main.ts — Nakama Server Module: Multiplayer Tic-Tac-Toe
// Server-authoritative: all game logic, validation, and state lives here.
// =============================================================================

// ─── Op Codes ────────────────────────────────────────────────────────────────
const OpCode = {
  // Server → Client
  GAME_STATE:      1,
  MOVE_REJECTED:   2,
  GAME_OVER:       3,
  TIMER_UPDATE:    4,
  PLAYER_JOINED:   5,
  PLAYER_LEFT:     6,
  RECONNECT_STATE: 7,
  // Client → Server
  MAKE_MOVE:       10,
  REQUEST_REMATCH: 11,
};

// ─── Constants ────────────────────────────────────────────────────────────────
const TURN_DURATION_MS = 30_000; // 30 seconds per turn
const TICK_RATE = 1;             // 1 tick/second for timer broadcasts

// ─── Win Lines ────────────────────────────────────────────────────────────────
const WIN_LINES: number[][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // columns
  [0, 4, 8], [2, 4, 6],             // diagonals
];

// ─── Interfaces ───────────────────────────────────────────────────────────────
interface BoardCell {
  value: string; // "X", "O", or ""
}

interface PlayerInfo {
  userId:    string;
  sessionId: string;
  username:  string;
  symbol:    string; // "X" or "O"
  connected: boolean;
}

interface MatchState {
  board:         BoardCell[];
  players:       PlayerInfo[];
  presences:     { [userId: string]: nkruntime.Presence };
  currentTurn:   string;
  turnDeadline:  number;
  status:        string; // "waiting" | "playing" | "finished"
  winner:        string | null;
  winLine:       number[] | null;
  moveCount:     number;
  matchId:       string;
  lastMoveAt:    number;
  rematchVotes:  string[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function emptyBoard(): BoardCell[] {
  const board: BoardCell[] = [];
  for (let i = 0; i < 9; i++) board.push({ value: "" });
  return board;
}

function checkWinner(board: BoardCell[]): { symbol: string | null; line: number[] | null } {
  for (const line of WIN_LINES) {
    const a = line[0], b = line[1], c = line[2];
    if (board[a].value !== "" && board[a].value === board[b].value && board[a].value === board[c].value) {
      return { symbol: board[a].value, line };
    }
  }
  return { symbol: null, line: null };
}

function isBoardFull(board: BoardCell[]): boolean {
  for (const cell of board) {
    if (cell.value === "") return false;
  }
  return true;
}

function makeInitialState(matchId: string): MatchState {
  return {
    board:        emptyBoard(),
    players:      [],
    presences:    {},
    currentTurn:  "",
    turnDeadline: 0,
    status:       "waiting",
    winner:       null,
    winLine:      null,
    moveCount:    0,
    matchId,
    lastMoveAt:   Date.now(),
    rematchVotes: [],
  };
}

function getConnectedPresences(state: MatchState): nkruntime.Presence[] {
  const result: nkruntime.Presence[] = [];
  for (const player of state.players) {
    if (player.connected && state.presences[player.userId]) {
      result.push(state.presences[player.userId]);
    }
  }
  return result;
}

function broadcastAll(dispatcher: nkruntime.MatchDispatcher, opCode: number, data: object, state: MatchState): void {
  const presences = getConnectedPresences(state);
  if (presences.length > 0) {
    dispatcher.broadcastMessage(opCode, JSON.stringify(data), presences, null, true);
  }
}

// Strip presences map before sending state (it's internal only)
function serializeState(state: MatchState): object {
  return {
    board:        state.board,
    players:      state.players.map(function(p) {
      return { userId: p.userId, username: p.username, symbol: p.symbol, connected: p.connected };
    }),
    currentTurn:  state.currentTurn,
    turnDeadline: state.turnDeadline,
    status:       state.status,
    winner:       state.winner,
    winLine:      state.winLine,
    moveCount:    state.moveCount,
    matchId:      state.matchId,
    rematchVotes: state.rematchVotes,
  };
}

// ─── Match Init ───────────────────────────────────────────────────────────────
const matchInit: nkruntime.MatchInitFunction = function(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  params: { [key: string]: string }
): { state: MatchState; tickRate: number; label: string } {
  logger.info("[TTT] Match init: " + ctx.matchId);
  const state = makeInitialState(ctx.matchId);
  const label = JSON.stringify({ open: true, players: 0 });
  return { state, tickRate: TICK_RATE, label };
};

// ─── Match Join Attempt ───────────────────────────────────────────────────────
const matchJoinAttempt: nkruntime.MatchJoinAttemptFunction = function(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: MatchState,
  presence: nkruntime.Presence,
  metadata: { [key: string]: any }
): { state: MatchState; accept: boolean; rejectMessage?: string } | null {

  // Allow reconnect
  for (const p of state.players) {
    if (p.userId === presence.userId) {
      logger.info("[TTT] Reconnect accepted: " + presence.userId);
      return { state, accept: true };
    }
  }

  if (state.players.length >= 2) {
    return { state, accept: false, rejectMessage: "Match is full" };
  }
  if (state.status === "finished") {
    return { state, accept: false, rejectMessage: "Match has ended" };
  }

  return { state, accept: true };
};

// ─── Match Join ───────────────────────────────────────────────────────────────
const matchJoin: nkruntime.MatchJoinFunction = function(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: MatchState,
  presences: nkruntime.Presence[]
): { state: MatchState } | null {

  for (const presence of presences) {
    // Store presence reference
    state.presences[presence.userId] = presence;

    // Reconnect?
    let found = false;
    for (const p of state.players) {
      if (p.userId === presence.userId) {
        p.sessionId = presence.sessionId;
        p.connected = true;
        found = true;
        logger.info("[TTT] Player reconnected: " + presence.username);
        // Send full state on reconnect
        dispatcher.broadcastMessage(
          OpCode.RECONNECT_STATE,
          JSON.stringify(serializeState(state)),
          [presence], null, true
        );
        break;
      }
    }

    if (!found) {
      const symbol = state.players.length === 0 ? "X" : "O";
      state.players.push({
        userId:    presence.userId,
        sessionId: presence.sessionId,
        username:  presence.username,
        symbol,
        connected: true,
      });
      logger.info("[TTT] New player: " + presence.username + " (" + symbol + ")");
    }
  }

  // Update label
  const open = state.players.length < 2;
  dispatcher.matchLabelUpdate(JSON.stringify({ open, players: state.players.length }));

  // Start game when 2 players are present
  if (state.players.length === 2 && state.status === "waiting") {
    state.status      = "playing";
    state.currentTurn = state.players[0].userId; // X goes first
    state.turnDeadline = Date.now() + TURN_DURATION_MS;
    state.lastMoveAt   = Date.now();

    logger.info("[TTT] Game started! First turn: " + state.currentTurn);

    const allPresences = getConnectedPresences(state);
    dispatcher.broadcastMessage(
      OpCode.PLAYER_JOINED,
      JSON.stringify({
        message: "Game started!",
        players: state.players.map(function(p) {
          return { userId: p.userId, username: p.username, symbol: p.symbol };
        }),
        firstTurn: state.currentTurn,
      }),
      allPresences, null, true
    );
    dispatcher.broadcastMessage(
      OpCode.GAME_STATE,
      JSON.stringify(serializeState(state)),
      allPresences, null, true
    );
  }

  return { state };
};

// ─── Match Leave ──────────────────────────────────────────────────────────────
const matchLeave: nkruntime.MatchLeaveFunction = function(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: MatchState,
  presences: nkruntime.Presence[]
): { state: MatchState } | null {

  for (const presence of presences) {
    delete state.presences[presence.userId];
    for (const p of state.players) {
      if (p.userId === presence.userId) {
        p.connected = false;
        logger.info("[TTT] Player disconnected: " + p.username);

        const remaining = getConnectedPresences(state);
        if (remaining.length > 0) {
          dispatcher.broadcastMessage(
            OpCode.PLAYER_LEFT,
            JSON.stringify({ userId: p.userId, username: p.username }),
            remaining, null, true
          );
        }
        break;
      }
    }
  }

  // Terminate if nobody is connected
  const anyConnected = getConnectedPresences(state).length > 0;
  if (!anyConnected && state.status !== "finished") {
    logger.info("[TTT] All players left — terminating match");
    return null;
  }

  return { state };
};

// ─── Match Loop ───────────────────────────────────────────────────────────────
const matchLoop: nkruntime.MatchLoopFunction = function(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: MatchState,
  messages: nkruntime.MatchMessage[]
): { state: MatchState } | null {

  // ── Process messages ──────────────────────────────────────────────────────
  for (const msg of messages) {
    const senderId = msg.sender.userId;
    let senderPlayer: PlayerInfo | null = null;
    for (const p of state.players) {
      if (p.userId === senderId) { senderPlayer = p; break; }
    }
    if (!senderPlayer) continue;

    const senderPresence = state.presences[senderId];
    if (!senderPresence) continue;

    if (msg.opCode === OpCode.MAKE_MOVE) {
      // ── Validate: game must be playing ──────────────────────────────────
      if (state.status !== "playing") {
        dispatcher.broadcastMessage(
          OpCode.MOVE_REJECTED,
          JSON.stringify({ reason: "Game is not in progress" }),
          [senderPresence], null, true
        );
        continue;
      }
      // ── Validate: must be sender's turn ─────────────────────────────────
      if (state.currentTurn !== senderId) {
        dispatcher.broadcastMessage(
          OpCode.MOVE_REJECTED,
          JSON.stringify({ reason: "Not your turn" }),
          [senderPresence], null, true
        );
        continue;
      }
      // ── Parse message ────────────────────────────────────────────────────
      let position = -1;
      try {
        const decoded = nk.binaryToString(msg.data);
        const parsed = JSON.parse(decoded);
        position = parsed.position;
      } catch (_) {
        dispatcher.broadcastMessage(
          OpCode.MOVE_REJECTED,
          JSON.stringify({ reason: "Invalid message format" }),
          [senderPresence], null, true
        );
        continue;
      }
      // ── Validate: position must be 0-8 ──────────────────────────────────
      if (position === undefined || position < 0 || position > 8 || Math.floor(position) !== position) {
        dispatcher.broadcastMessage(
          OpCode.MOVE_REJECTED,
          JSON.stringify({ reason: "Position must be 0-8" }),
          [senderPresence], null, true
        );
        continue;
      }
      // ── Validate: cell must be empty ─────────────────────────────────────
      if (state.board[position].value !== "") {
        dispatcher.broadcastMessage(
          OpCode.MOVE_REJECTED,
          JSON.stringify({ reason: "Cell already occupied" }),
          [senderPresence], null, true
        );
        continue;
      }

      // ✅ Apply the valid move
      state.board[position].value = senderPlayer.symbol;
      state.moveCount++;
      state.lastMoveAt = Date.now();
      logger.info("[TTT] Move: " + senderPlayer.username + " (" + senderPlayer.symbol + ") at " + position);

      // ── Check win ────────────────────────────────────────────────────────
      const result = checkWinner(state.board);
      if (result.symbol !== null) {
        let winnerPlayer: PlayerInfo | null = null;
        for (const p of state.players) {
          if (p.symbol === result.symbol) { winnerPlayer = p; break; }
        }
        state.status  = "finished";
        state.winner  = winnerPlayer ? winnerPlayer.userId : null;
        state.winLine = result.line;

        recordResult(nk, logger, state, winnerPlayer ? winnerPlayer.userId : null);

        const allPres = getConnectedPresences(state);
        dispatcher.broadcastMessage(OpCode.GAME_STATE, JSON.stringify(serializeState(state)), allPres, null, true);
        dispatcher.broadcastMessage(
          OpCode.GAME_OVER,
          JSON.stringify({
            winner:   winnerPlayer ? winnerPlayer.userId : null,
            username: winnerPlayer ? winnerPlayer.username : null,
            symbol:   result.symbol,
            winLine:  result.line,
            isDraw:   false,
          }),
          allPres, null, true
        );

      } else if (isBoardFull(state.board)) {
        // ── Draw ──────────────────────────────────────────────────────────
        state.status = "finished";
        state.winner = "draw";

        recordResult(nk, logger, state, null);

        const allPres = getConnectedPresences(state);
        dispatcher.broadcastMessage(OpCode.GAME_STATE, JSON.stringify(serializeState(state)), allPres, null, true);
        dispatcher.broadcastMessage(
          OpCode.GAME_OVER,
          JSON.stringify({ winner: null, isDraw: true }),
          allPres, null, true
        );

      } else {
        // ── Next turn ─────────────────────────────────────────────────────
        for (const p of state.players) {
          if (p.userId !== senderId) {
            state.currentTurn = p.userId;
            break;
          }
        }
        state.turnDeadline = Date.now() + TURN_DURATION_MS;

        const allPres = getConnectedPresences(state);
        dispatcher.broadcastMessage(OpCode.GAME_STATE, JSON.stringify(serializeState(state)), allPres, null, true);
      }

    } else if (msg.opCode === OpCode.REQUEST_REMATCH) {
      if (state.status !== "finished") continue;

      let alreadyVoted = false;
      for (const uid of state.rematchVotes) {
        if (uid === senderId) { alreadyVoted = true; break; }
      }
      if (!alreadyVoted) state.rematchVotes.push(senderId);

      if (state.rematchVotes.length === 2) {
        // Reset — swap symbols
        const symbolMap: { [uid: string]: string } = {};
        for (const p of state.players) symbolMap[p.userId] = p.symbol;

        state.board        = emptyBoard();
        state.status       = "playing";
        state.winner       = null;
        state.winLine      = null;
        state.moveCount    = 0;
        state.rematchVotes = [];
        state.lastMoveAt   = Date.now();

        for (const p of state.players) {
          p.symbol = symbolMap[p.userId] === "X" ? "O" : "X";
        }
        // X goes first
        for (const p of state.players) {
          if (p.symbol === "X") { state.currentTurn = p.userId; break; }
        }
        state.turnDeadline = Date.now() + TURN_DURATION_MS;

        logger.info("[TTT] Rematch started!");
        const allPres = getConnectedPresences(state);
        dispatcher.broadcastMessage(OpCode.GAME_STATE, JSON.stringify(serializeState(state)), allPres, null, true);
      } else {
        // Notify others of the vote
        const allPres = getConnectedPresences(state);
        const payload = serializeState(state) as any;
        payload.rematchRequested = senderId;
        dispatcher.broadcastMessage(OpCode.GAME_STATE, JSON.stringify(payload), allPres, null, true);
      }
    }
  }

  // ── Timer tick ────────────────────────────────────────────────────────────
  if (state.status === "playing" && state.players.length === 2) {
    const now       = Date.now();
    const remaining = Math.ceil((state.turnDeadline - now) / 1000);
    const allPres   = getConnectedPresences(state);

    if (allPres.length > 0) {
      dispatcher.broadcastMessage(
        OpCode.TIMER_UPDATE,
        JSON.stringify({ remaining: remaining < 0 ? 0 : remaining }),
        allPres, null, true
      );
    }

    // ── Turn timeout ──────────────────────────────────────────────────────
    if (now >= state.turnDeadline) {
      let timedOutPlayer: PlayerInfo | null = null;
      let winnerPlayer:   PlayerInfo | null = null;
      for (const p of state.players) {
        if (p.userId === state.currentTurn) timedOutPlayer = p;
        else winnerPlayer = p;
      }

      logger.info("[TTT] Turn timeout! " + (timedOutPlayer ? timedOutPlayer.username : "?") + " forfeits");

      state.status = "finished";
      state.winner = winnerPlayer ? winnerPlayer.userId : null;
      state.winLine = null;

      recordResult(nk, logger, state, winnerPlayer ? winnerPlayer.userId : null);

      if (allPres.length > 0) {
        dispatcher.broadcastMessage(OpCode.GAME_STATE, JSON.stringify(serializeState(state)), allPres, null, true);
        dispatcher.broadcastMessage(
          OpCode.GAME_OVER,
          JSON.stringify({
            winner:    winnerPlayer ? winnerPlayer.userId : null,
            username:  winnerPlayer ? winnerPlayer.username : null,
            symbol:    winnerPlayer ? winnerPlayer.symbol : null,
            isDraw:    false,
            byTimeout: true,
            timedOut:  timedOutPlayer ? timedOutPlayer.userId : null,
          }),
          allPres, null, true
        );
      }
    }
  }

  // ── Idle cleanup after finish ─────────────────────────────────────────────
  if (state.status === "finished" && (Date.now() - state.lastMoveAt) > 300_000) {
    logger.info("[TTT] Match idle 5min after finish — terminating");
    return null;
  }

  return { state };
};

// ─── Match Terminate ──────────────────────────────────────────────────────────
const matchTerminate: nkruntime.MatchTerminateFunction = function(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: MatchState,
  graceSeconds: number
): { state: MatchState } | null {
  logger.info("[TTT] Match terminated: " + ctx.matchId);
  return null;
};

// ─── Match Signal ─────────────────────────────────────────────────────────────
const matchSignal: nkruntime.MatchSignalFunction = function(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: MatchState,
  data: string
): { state: MatchState; data?: string } {
  return { state, data: "ok" };
};

// ─── Record Game Result ───────────────────────────────────────────────────────
function recordResult(
  nk: nkruntime.Nakama,
  logger: nkruntime.Logger,
  state: MatchState,
  winnerUserId: string | null
): void {
  try {
    for (const player of state.players) {
      const isDraw   = winnerUserId === null;
      const isWinner = winnerUserId === player.userId;

      // Read existing stats
      let stats = { wins: 0, losses: 0, draws: 0, totalGames: 0 };
      try {
        const reads = nk.storageRead([{ collection: "player_stats", key: "tictactoe", userId: player.userId }]);
        if (reads.length > 0) stats = JSON.parse(reads[0].value);
      } catch (_) {}

      if (isDraw)        stats.draws++;
      else if (isWinner) stats.wins++;
      else               stats.losses++;
      stats.totalGames++;

      nk.storageWrite([{
        collection:      "player_stats",
        key:             "tictactoe",
        userId:          player.userId,
        value:           JSON.stringify(stats),
        permissionRead:  2,
        permissionWrite: 0,
      }]);

      // Update leaderboard with total wins
      if (isWinner) {
        try {
          nk.leaderboardRecordWrite(
            "tictactoe_wins", player.userId, player.username,
            stats.wins, 0,
            { draws: stats.draws, losses: stats.losses }
          );
        } catch (e) {
          logger.warn("[TTT] Leaderboard write failed: " + e);
        }
      }
    }
  } catch (e) {
    logger.error("[TTT] recordResult error: " + e);
  }
}

// ─── RPCs ─────────────────────────────────────────────────────────────────────
const rpcGetPlayerStats: nkruntime.RpcFunction = function(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) throw new Error("Unauthenticated");
  let stats = { wins: 0, losses: 0, draws: 0, totalGames: 0 };
  try {
    const reads = nk.storageRead([{ collection: "player_stats", key: "tictactoe", userId: ctx.userId }]);
    if (reads.length > 0) stats = JSON.parse(reads[0].value);
  } catch (_) {}
  return JSON.stringify(stats);
};

const rpcGetLeaderboard: nkruntime.RpcFunction = function(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  try {
    const records = nk.leaderboardRecordsList("tictactoe_wins", [], 20, undefined, undefined);
    const leaderboard = (records.records || []).map(function(r, idx) {
      return {
        rank:     idx + 1,
        userId:   r.ownerId,
        username: r.username,
        wins:     r.score,
        draws:    (r.metadata as any).draws || 0,
        losses:   (r.metadata as any).losses || 0,
      };
    });
    return JSON.stringify({ leaderboard });
  } catch (e) {
    logger.error("[TTT] rpcGetLeaderboard: " + e);
    return JSON.stringify({ leaderboard: [] });
  }
};

// ─── Matchmaker ───────────────────────────────────────────────────────────────
const matchmakerMatched: nkruntime.MatchmakerMatchedFunction = function(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  matches: nkruntime.MatchmakerResult[]
): string | void {
  logger.info("[TTT] Matchmaker matched " + matches.length + " players");
  const matchId = nk.matchCreate("tictactoe", {});
  logger.info("[TTT] Created match: " + matchId);
  return matchId;
};

// ─── InitModule ───────────────────────────────────────────────────────────────
function InitModule(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  initializer: nkruntime.Initializer
): Error | void {
  logger.info("[TTT] Initializing TicTacToe module v1.0.0");

  initializer.registerMatch("tictactoe", {
    matchInit,
    matchJoinAttempt,
    matchJoin,
    matchLeave,
    matchLoop,
    matchTerminate,
    matchSignal,
  });

  initializer.registerRpc("get_player_stats", rpcGetPlayerStats);
  initializer.registerRpc("get_leaderboard",  rpcGetLeaderboard);
  initializer.registerMatchmakerMatched(matchmakerMatched);

  // Create leaderboard on startup (safe to call multiple times)
  try {
    nk.leaderboardCreate("tictactoe_wins", false, "desc", "set", undefined, true);
  } catch (_) {}

  logger.info("[TTT] Module initialized successfully");
}


