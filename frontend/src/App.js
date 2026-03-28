// src/App.js
import React, { useEffect } from "react";
import { GameProvider, useGame } from "./context/GameContext";
import LoginPage from "./components/LoginPage";
import Lobby     from "./components/Lobby";
import GameBoard from "./components/GameBoard";
import { Toaster } from "react-hot-toast";
import "./styles/app.css";
/* eslint-disable */

function InnerApp() {
  const { user, matchId, matchStatus, authLoading, tryRestoreSession } = useGame();

  // Attempt to restore a saved session on first load
  useEffect(() => {
    tryRestoreSession();
  }, []); // eslint-disable-line

  if (authLoading) {
    return (
      <div className="splash">
        <div className="splash-logo">
          <span className="logo-x">✕</span>
          <span className="logo-o">○</span>
        </div>
        <p className="splash-text">Connecting to server…</p>
      </div>
    );
  }

  if (!user) return <LoginPage />;

  const inGame =
    matchId !== null ||
    matchStatus === "waiting" ||
    matchStatus === "playing"  ||
    matchStatus === "finished";

  if (inGame) return <GameBoard />;

  return <Lobby />;
}

export default function App() {
  return (
    <GameProvider>
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 3500,
          style: {
            background:   "#111827",
            color:        "#f1f5f9",
            border:       "1px solid #1e293b",
            borderRadius: "12px",
            fontFamily:   "Syne, sans-serif",
            fontSize:     "0.9rem",
          },
          success: { iconTheme: { primary: "#22d3ee", secondary: "#0f172a" } },
          error:   { iconTheme: { primary: "#f87171", secondary: "#0f172a" } },
        }}
      />
      <InnerApp />
    </GameProvider>
  );
}
