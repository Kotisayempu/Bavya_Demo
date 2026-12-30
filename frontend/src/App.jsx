import React from 'react';
// ...keep your existing imports below this line

import { useState, useEffect } from "react";
import { registerUser, loginUser, fetchAllUsers, updateUserStatus, fetchUserData, saveUserData, deleteUserData } from "./api";

function App() {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem("user");
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const [authMode, setAuthMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [adminUsers, setAdminUsers] = useState([]);
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  useEffect(() => {
    if (!user) return;
    if (user.role === "admin") {
      loadAdminUsers();
    } else {
      loadUserData();
    }
  }, [user]);

  async function loadAdminUsers() {
    try {
      const data = await fetchAllUsers();
      setAdminUsers(data.users);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadUserData() {
    try {
      const data = await fetchUserData();
      setItems(data.items);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");

    try {
      if (authMode === "register") {
        const res = await registerUser(username, password);
        setMessage(res.message);
        setUsername("");
        setPassword("");
        setAuthMode("login");
      } else {
        const res = await loginUser(username, password);
        localStorage.setItem("token", res.token);
        localStorage.setItem("user", JSON.stringify(res.user));
        setUser(res.user);
        setUsername("");
        setPassword("");
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleStatusChange(userId, status) {
    setError("");
    setMessage("");
    try {
      const res = await updateUserStatus(userId, status);
      setMessage(res.message);
      loadAdminUsers();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveData(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      await saveUserData(title, content);
      setTitle("");
      setContent("");
      setMessage("Data saved successfully!");
      loadUserData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteItem(itemId) {
    setError("");
    try {
      await deleteUserData(itemId);
      loadUserData();
    } catch (err) {
      setError(err.message);
    }
  }

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setAdminUsers([]);
    setItems([]);
    setMessage("");
    setError("");
  }

  if (!user) {
    return (
      <div className="container">
        <div className="card">
          <h1>Bavya Demo App</h1>
          <div className="tabs">
            <button
              type="button"
              className={authMode === "login" ? "active" : ""}
              onClick={() => {
                setAuthMode("login");
                setError("");
                setMessage("");
              }}
            >
              Login
            </button>
            <button
              type="button"
              className={authMode === "register" ? "active" : ""}
              onClick={() => {
                setAuthMode("register");
                setError("");
                setMessage("");
              }}
            >
              Register
            </button>
          </div>

          {error && <p className="alert error">{error}</p>}
          {message && <p className="alert success">{message}</p>}

          <form onSubmit={handleAuthSubmit}>
            <label>Username</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              required
            />

            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
            />

            <button type="submit" className="primary-btn">
              {authMode === "login" ? "Login" : "Register"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (user.role === "admin") {
    return (
      <div className="container">
        <div className="card wide">
          <div className="header">
            <h2>Admin Dashboard ({user.username})</h2>
            <button type="button" className="logout-btn" onClick={handleLogout}>
              Logout
            </button>
          </div>

          {error && <p className="alert error">{error}</p>}
          {message && <p className="alert success">{message}</p>}

          <h3>Registered Users</h3>
          {adminUsers.length === 0 ? (
            <p>No registered users yet.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Status</th>
                  <th>Registered At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {adminUsers.map((u) => (
                  <tr key={u.id}>
                    <td>{u.username}</td>
                    <td>
                      <span className={`badge ${u.status}`}>{u.status}</span>
                    </td>
                    <td>{u.created_at}</td>
                    <td className="actions">
                      <button
                        type="button"
                        className="approve-btn"
                        disabled={u.status === "approved"}
                        onClick={() => handleStatusChange(u.id, "approved")}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="reject-btn"
                        disabled={u.status === "rejected"}
                        onClick={() => handleStatusChange(u.id, "rejected")}
                      >
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="card wide">
        <div className="header">
          <h2>Welcome, {user.username}</h2>
          <button type="button" className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>

        {error && <p className="alert error">{error}</p>}
        {message && <p className="alert success">{message}</p>}

        <form onSubmit={handleSaveData} className="data-form">
          <h3>Save New Data</h3>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            required
          />
          <textarea
            rows="3"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write something to save..."
            required
          />
          <button type="submit" className="primary-btn">
            Save Data
          </button>
        </form>

        <h3>Your Saved Data</h3>
        {items.length === 0 ? (
          <p>No saved data yet.</p>
        ) : (
          <div className="items-list">
            {items.map((item) => (
              <div key={item.id} className="item-card">
                <div>
                  <h4>{item.title}</h4>
                  <p>{item.content}</p>
                  <small>{item.created_at}</small>
                </div>
                <button
                  type="button"
                  className="reject-btn"
                  onClick={() => handleDeleteItem(item.id)}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
