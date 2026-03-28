// src/components/GameBoard.js
import React, { useState } from "react";
import { useGame } from "../context/GameContext";
import toast from "react-hot-toast";

// ── X Symbol (SVG with draw animation) ────────────────────────────────────────
function XMark() {
  return (
    <svg viewBox="0 0 100 100" className="sym sym-x">
      <line x1="20" y1="20" x2="80" y2="80" strokeLinecap="round" />
      <line x1="80" y1="20" x2="20" y2="80" strokeLinecap="round" />
    </svg>
  );
}

// ── O Symbol (SVG with draw animation) ────────────────────────────────────────
function OMark() {
  return (
    <svg viewBox="0 0 100 100" className="sym sym-o">
      <circle cx="50" cy="50" r="33" fill="none" />
    </svg>
  );
}

// ── Single Board Cell ──────────────────────────────────────────────────────────
function Cell({ index, value, isWinCell, canClick, onClick }) {
  const cls = [
    "cell",
    value === "X"  ? "cell-x"      : "",
    value === "O"  ? "cell-o"      : "",
    isWinCell      ? "cell-winner" : "",
    canClick       ? "cell-active" : "",
  ].filter(Boolean).join(" ");

  return (
    <button
      className={cls}
      onClick={() => canClick && onClick(index)}
      disabled={!canClick || !!value}
      aria-label={"Cell " + (index + 1) + (value ? ": " + value : "")}
    >
      {value === "X" && <XMark />}
      {value === "O" && <OMark />}
    </button>
  );
}

// ── Timer Bar ─────────────────────────────────────────────────────────────────
function TimerBar({ timeRemaining, isMyTurn }) {
  const pct    = Math.max(0, Math.min(100, (timeRemaining / 30) * 100));
  const urgent = timeRemaining <= 10;

  return (
    <div className={"timer" + (isMyTurn ? " timer-mine" : "") + (urgent ? " timer-urgent" : "")}>
      <div className="timer-label">
        <span>{isMyTurn ? "⏱ Your turn" : "⏱ Opponent's turn"}</span>
        <span className={"timer-num" + (urgent ? " timer-num-urgent" : "")}>
          {timeRemaining}s
        </span>
      </div>
      <div className="timer-track">
        <div
          className="timer-fill"
          style={{ width: pct + "%", transition: "width 1s linear" }}
        />
      </div>
    </div>
  );
}

// ── Player Card ───────────────────────────────────────────────────────────────
function PlayerCard({ player, isActive, isMe }) {
  return (
    <div className={"pcard" + (isActive ? " pcard-active" : "") + (isMe ? " pcard-me" : "")}>
      <div className={"pcard-sym pcard-sym-" + player.symbol.toLowerCase()}>
        {player.symbol}
      </div>
      <div className="pcard-info">
        <span className="pcard-name">{player.username}{isMe ? " (You)" : ""}</span>
        <span className="pcard-status">{isActive ? "Thinking…" : "Waiting"}</span>
      </div>
      {isActive && <div className="pcard-pulse" />}
    </div>
  );
}

// ── Game Over Overlay ─────────────────────────────────────────────────────────
function GameOver({ winner, players, myUserId, rematchVotes, onRematch, onLeave }) {
  const isDraw   = !winner || winner === "draw";
  const iWon     = winner === myUserId;
  const winPlayer = players.find(p => p.userId === winner);
  const iVoted   = rematchVotes && rematchVotes.includes(myUserId);
  const theyVoted = rematchVotes && rematchVotes.length > 0 && !iVoted;

  return (
    <div className={"gameover" + (isDraw ? " go-draw" : iWon ? " go-win" : " go-loss")}>
      <div className="go-emoji">{isDraw ? "🤝" : iWon ? "🎉" : "😔"}</div>
      <h2 className="go-title">
        {isDraw
          ? "It's a Draw!"
          : iWon
          ? "You Win!"
          : (winPlayer ? winPlayer.username : "Opponent") + " Wins!"}
      </h2>

      {theyVoted && !iVoted && (
        <p className="go-notice">Opponent wants a rematch!</p>
      )}
      {iVoted && (
        <p className="go-notice">Waiting for opponent…</p>
      )}

      <div className="go-actions">
        <button
          className="btn btn-primary"
          onClick={onRematch}
          disabled={iVoted}
        >
          {iVoted ? "⏳ Waiting…" : "🔄 Rematch"}
        </button>
        <button className="btn btn-ghost" onClick={onLeave}>
          ← Lobby
        </button>
      </div>
    </div>
  );
}

// ── Waiting Room ──────────────────────────────────────────────────────────────
function WaitingRoom({ matchId, onLeave }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard.writeText(matchId).then(() => {
      setCopied(true);
      toast.success("Room ID copied!");
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="waiting">
      <div className="waiting-spinner"><div className="orbit" /></div>
      <h2>Waiting for Opponent</h2>
      <p>Share your Room ID with a friend</p>
      <div className="waiting-id-box">
        <code className="waiting-id">{matchId ? matchId.replace(/\.$/, '') : ''}</code>
        <button className="btn btn-primary" onClick={copy}>
          {copied ? "✓ Copied" : "Copy ID"}
        </button>
      </div>
      <button className="btn btn-ghost btn-sm" onClick={onLeave}>
        ← Back to Lobby
      </button>
    </div>
  );
}

// ── Main Board Page ───────────────────────────────────────────────────────────
export default function GameBoard() {
  const {
    user,
    matchId,
    matchStatus,
    board,
    players,
    currentTurn,
    winner,
    winLine,
    isMyTurn,
    mySymbol,
    timeRemaining,
    rematchVotes,
    makeMove,
    requestRematch,
    leaveMatch,
  } = useGame();

  const isWaiting  = matchStatus === "waiting";
  const isPlaying  = matchStatus === "playing";
  const isFinished = matchStatus === "finished";

  const handleMove = async (pos) => {
    try {
      await makeMove(pos);
    } catch (e) {
      toast.error("Move failed: " + e.message);
    }
  };

  const handleRematch = async () => {
    try {
      await requestRematch();
      toast("Rematch requested!", { icon: "🔄" });
    } catch (e) {
      toast.error("Rematch failed");
    }
  };

  const handleLeave = async () => {
    await leaveMatch();
  };

  return (
    <div className="board-page">

      {/* Header */}
      <div className="board-header">
        <button className="btn btn-ghost btn-sm" onClick={handleLeave}>
          ← Lobby
        </button>
        <h2 className="board-title">
          <span className="logo-x">✕</span>
          <span className="logo-o">○</span>
          TicTacToe
        </h2>
        {matchId && (
          <button
            className="btn btn-ghost btn-sm"
            title={matchId}
            onClick={() => {
              navigator.clipboard.writeText(matchId);
              toast.success("Room ID copied!");
            }}
          >
            📋 Copy ID
          </button>
        )}
      </div>

      {/* Waiting */}
      {isWaiting && (
        <WaitingRoom matchId={matchId} onLeave={handleLeave} />
      )}

      {/* Game */}
      {(isPlaying || isFinished) && (
        <>
          {/* Players */}
          <div className="players-row">
            {players.map(p => (
              <PlayerCard
                key={p.userId}
                player={p}
                isActive={currentTurn === p.userId && isPlaying}
                isMe={p.userId === (user && user.userId)}
              />
            ))}
          </div>

          {/* Timer */}
          {isPlaying && (
            <TimerBar timeRemaining={timeRemaining} isMyTurn={isMyTurn} />
          )}

          {/* Turn hint */}
          {isPlaying && (
            <div className={"turn-hint" + (isMyTurn ? " turn-hint-mine" : "")}>
              {isMyTurn
                ? "Your turn! You are " + mySymbol
                : "Opponent is thinking…"}
            </div>
          )}

          {/* Board */}
          <div className="board">
            {board.map((cell, i) => (
              <Cell
                key={i}
                index={i}
                value={cell.value}
                isWinCell={winLine ? winLine.indexOf(i) !== -1 : false}
                canClick={isMyTurn && isPlaying && !cell.value}
                onClick={handleMove}
              />
            ))}
          </div>

          {/* Game over */}
          {isFinished && (
            <GameOver
              winner={winner}
              players={players}
              myUserId={user && user.userId}
              rematchVotes={rematchVotes}
              onRematch={handleRematch}
              onLeave={handleLeave}
            />
          )}
        </>
      )}
    </div>
  );
}
