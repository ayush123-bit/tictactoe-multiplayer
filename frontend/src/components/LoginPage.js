// src/components/LoginPage.js
import React, { useState } from "react";
import { useGame } from "../context/GameContext";
import toast from "react-hot-toast";

export default function LoginPage() {
  const { authenticate } = useGame();
  const [username, setUsername] = useState("");
  const [loading,  setLoading]  = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = username.trim();
    if (name.length < 2) {
      toast.error("Username must be at least 2 characters");
      return;
    }
    setLoading(true);
    try {
      await authenticate(name);
    } catch (err) {
      toast.error("Connection failed: " + (err.message || "Check Nakama is running"));
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">
          <span className="logo-x">✕</span>
          <span className="logo-o">○</span>
        </div>
        <h1 className="login-title">TicTacToe</h1>
        <p className="login-subtitle">Multiplayer · Real-time · Server-authoritative</p>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="username">Your Username</label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Enter a username..."
              maxLength={20}
              autoComplete="off"
              autoFocus
              disabled={loading}
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary btn-large"
            disabled={loading || !username.trim()}
          >
            {loading ? <span className="spinner" /> : "Enter Game"}
          </button>
        </form>

        <div className="login-features">
          <span className="feature-pill">⚡ Real-time</span>
          <span className="feature-pill">🏆 Leaderboard</span>
          <span className="feature-pill">⏱ 30s Turns</span>
          <span className="feature-pill">🔄 Rematch</span>
        </div>
      </div>
    </div>
  );
}
