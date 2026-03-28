// src/components/Lobby.js
import React, { useState, useEffect } from "react";
import { useGame } from "../context/GameContext";
import toast from "react-hot-toast";

export default function Lobby() {
  const {
    user,
    playerStats,
    leaderboard,
    openMatches,
    isMatchmaking,
    createMatch,
    joinMatch,
    startMatchmaking,
    cancelMatchmaking,
    refreshOpenMatches,
    loadStats,
    loadLeaderboard,
  } = useGame();

  const [joinId,     setJoinId]     = useState("");
  const [tab,        setTab]        = useState("play");
  const [creating,   setCreating]   = useState(false);
  const [joining,    setJoining]    = useState(false);

  useEffect(() => {
    loadStats();
    refreshOpenMatches();
  }, []);

  useEffect(() => {
    if (tab === "leaderboard") loadLeaderboard();
  }, [tab]);

  const handleCreate = async () => {
    setCreating(true);
    try {
      await createMatch();
      toast.success("Room created! Waiting for opponent...");
    } catch (e) {
      toast.error("Failed to create match: " + e.message);
      setCreating(false);
    }
  };

  const handleJoin = async () => {
    const id = joinId.trim();
    if (!id) { toast.error("Enter a match ID"); return; }
    setJoining(true);
    try {
      await joinMatch(id);
    } catch (e) {
      toast.error("Failed to join: " + (e.message || "Invalid match ID"));
      setJoining(false);
    }
  };

  const handleMatchmaking = async () => {
    if (isMatchmaking) {
      await cancelMatchmaking();
    } else {
      await startMatchmaking();
    }
  };

  return (
    <div className="lobby">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header className="lobby-header">
        <h1 className="lobby-title">
          <span className="logo-x">✕</span>
          <span className="logo-o">○</span>
          TicTacToe
        </h1>

        <div className="user-badge">
          <div className="user-avatar">{user && user.username[0].toUpperCase()}</div>
          <span className="user-name">{user && user.username}</span>
          {playerStats && (
            <div className="user-stats-mini">
              <span className="stat-w">W:{playerStats.wins}</span>
              <span className="stat-l">L:{playerStats.losses}</span>
              <span className="stat-d">D:{playerStats.draws}</span>
            </div>
          )}
        </div>
      </header>

      {/* ── Tabs ────────────────────────────────────────────────────────── */}
      <div className="lobby-tabs">
        <button
          className={"tab-btn" + (tab === "play" ? " active" : "")}
          onClick={() => setTab("play")}
        >
          🎮 Play
        </button>
        <button
          className={"tab-btn" + (tab === "leaderboard" ? " active" : "")}
          onClick={() => setTab("leaderboard")}
        >
          🏆 Leaderboard
        </button>
      </div>

      {/* ── Play Tab ────────────────────────────────────────────────────── */}
      {tab === "play" && (
        <div className="lobby-content">

          {/* Quick Match */}
          <div className="lobby-card lobby-card--featured">
            <div className="card-icon">🔍</div>
            <h2>Quick Match</h2>
            <p>Auto-match with a random opponent instantly</p>
            <button
              className={"btn btn-large " + (isMatchmaking ? "btn-danger" : "btn-primary")}
              onClick={handleMatchmaking}
            >
              {isMatchmaking
                ? (<><span className="spinner" /> Cancel Search</>)
                : "Find Opponent"}
            </button>
            {isMatchmaking && (
              <div className="search-status">
                <span className="pulse-dot" />
                Searching for opponent...
              </div>
            )}
          </div>

          <div className="or-divider"><span>or</span></div>

          {/* Create Room */}
          <div className="lobby-card">
            <div className="card-icon">🎲</div>
            <h2>Create Private Room</h2>
            <p>Get a room ID to share with a friend</p>
            <button
              className="btn btn-secondary btn-large"
              onClick={handleCreate}
              disabled={creating}
            >
              {creating ? <span className="spinner" /> : "Create Room"}
            </button>
          </div>

          {/* Join by ID */}
          <div className="lobby-card">
            <div className="card-icon">🔗</div>
            <h2>Join by Room ID</h2>
            <p>Enter the room ID your friend shared</p>
            <div className="join-row">
              <input
                type="text"
                placeholder="Paste room ID here..."
                value={joinId}
                onChange={e => setJoinId(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleJoin()}
                disabled={joining}
              />
              <button
                className="btn btn-secondary"
                onClick={handleJoin}
                disabled={joining || !joinId.trim()}
              >
                {joining ? <span className="spinner" /> : "Join"}
              </button>
            </div>
          </div>

          {/* Open Matches */}
          {openMatches.length > 0 && (
            <div className="lobby-card">
              <h2>🚪 Open Rooms</h2>
              <div className="open-match-list">
                {openMatches.map(m => (
                  <div key={m.match_id} className="open-match-row">
                    <code className="open-match-id">{m.match_id.slice(0, 12)}…</code>
                    <span className="open-match-size">{m.size}/2</span>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => joinMatch(m.match_id)}
                    >
                      Join
                    </button>
                  </div>
                ))}
              </div>
              <button className="btn btn-ghost btn-sm" onClick={refreshOpenMatches}>
                ↻ Refresh
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Leaderboard Tab ─────────────────────────────────────────────── */}
      {tab === "leaderboard" && (
        <div className="lobby-content">
          <div className="leaderboard-card">
            <h2>🏆 Top Players</h2>
            {leaderboard.length === 0 ? (
              <p className="lb-empty">No games played yet — be the first!</p>
            ) : (
              <div className="lb-table">
                <div className="lb-header">
                  <span>Rank</span>
                  <span>Player</span>
                  <span>W</span>
                  <span>L</span>
                  <span>D</span>
                </div>
                {leaderboard.map((row, i) => (
                  <div
                    key={row.userId}
                    className={"lb-row"
                      + (row.userId === (user && user.userId) ? " lb-row--me" : "")
                      + (i < 3 ? " lb-row--top" : "")
                    }
                  >
                    <span>{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : "#" + row.rank}</span>
                    <span className="lb-name">{row.username}</span>
                    <span className="lb-w">{row.wins}</span>
                    <span className="lb-l">{row.losses}</span>
                    <span className="lb-d">{row.draws}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
