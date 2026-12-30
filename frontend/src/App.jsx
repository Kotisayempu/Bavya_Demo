import React, { useState, useEffect } from "react";
import { registerUser, loginUser, getAllUsers, updateUserStatus, getUserData, createUserData, deleteUserData } from "./api";
import "./App.css";

function App() {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem("user");
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const [authMode, setAuthMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [items, setItems] = useState([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  const [usersList, setUsersList] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setItems([]);
    setUsersList([]);
    setMessage("");
    setError("");
  };

  const loadDashboardData = async (currentUser) => {
    setError("");
    try {
      const dataRes = await getUserData();
      setItems(dataRes.items || []);

      if (currentUser.role === "admin") {
        const usersRes = await getAllUsers();
        setUsersList(usersRes.users || []);
      }
    } catch (err) {
      if (err.status === 401) {
        handleLogout();
      }
      setError(err.message);
    }
  };

  useEffect(() => {
    if (user) {
      loadDashboardData(user);
    }
  }, [user]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");
    setLoading(true);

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
    } finally {
      setLoading(false);
    }
  };

  const handleCreateItem = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");

    try {
      const res = await createUserData(title, content);
      setMessage(res.message);
      setTitle("");
      setContent("");
      await loadDashboardData(user);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteItem = async (itemId) => {
    setMessage("");
    setError("");

    try {
      const res = await deleteUserData(itemId);
      setMessage(res.message);
      setItems((prev) => prev.filter((item) => item.id !== itemId));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleStatusChange = async (userId, newStatus) => {
    setMessage("");
    setError("");

    try {
      const res = await updateUserStatus(userId, newStatus);
      setMessage(res.message);
      setUsersList((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, status: newStatus } : u))
      );
    } catch (err) {
      setError(err.message);
    }
  };

  if (!user) {
    return (
      <div className="container auth-container">
        <div className="card">
          <h1>{authMode === "login" ? "Login" : "Register"}</h1>

          {message && <div className="alert success">{message}</div>}
          {error && <div className="alert error">{error}</div>}

          <form onSubmit={handleAuthSubmit} className="form">
            <label>
              Username
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
              />
            </label>

            <button type="submit" className="btn primary" disabled={loading}>
              {loading
                ? "Please wait..."
                : authMode === "login"
                ? "Login"
                : "Register"}
            </button>
          </form>

          <p className="switch-text">
            {authMode === "login" ? (
              <>
                Don&apos;t have an account?{" "}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setAuthMode("register");
                    setError("");
                    setMessage("");
                  }}
                >
                  Register
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setAuthMode("login");
                    setError("");
                    setMessage("");
                  }}
                >
                  Login
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <header className="header">
        <div>
          <h1>Welcome, {user.username}</h1>
          <span className="badge role">{user.role}</span>
        </div>
        <button type="button" className="btn secondary" onClick={handleLogout}>
          Logout
        </button>
      </header>

      {message && <div className="alert success">{message}</div>}
      {error && <div className="alert error">{error}</div>}

      {user.role === "admin" && (
        <section className="card section">
          <h2>User Approvals (Admin)</h2>
          {usersList.length === 0 ? (
            <p className="empty-text">No registered users yet.</p>
          ) : (
            <div className="table-wrapper">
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
                  {usersList.map((u) => (
                    <tr key={u.id}>
                      <td>{u.username}</td>
                      <td>
                        <span className={`badge ${u.status}`}>{u.status}</span>
                      </td>
                      <td>{u.created_at}</td>
                      <td className="actions">
                        <button
                          type="button"
                          className="btn small approve"
                          disabled={u.status === "approved"}
                          onClick={() => handleStatusChange(u.id, "approved")}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="btn small reject"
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
            </div>
          )}
        </section>
      )}

      <section className="card section">
        <h2>Add New Note</h2>
        <form onSubmit={handleCreateItem} className="form">
          <label>
            Title
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter title"
              required
            />
          </label>

          <label>
            Content
            <textarea
              rows="3"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Enter content"
              required
            />
          </label>

          <button type="submit" className="btn primary">
            Save Note
          </button>
        </form>
      </section>

      <section className="card section">
        <h2>My Saved Notes</h2>
        {items.length === 0 ? (
          <p className="empty-text">No notes found. Add your first note above.</p>
        ) : (
          <div className="notes-grid">
            {items.map((item) => (
              <div key={item.id} className="note-card">
                <div className="note-header">
                  <h3>{item.title}</h3>
                  <button
                    type="button"
                    className="btn small reject"
                    onClick={() => handleDeleteItem(item.id)}
                  >
                    Delete
                  </button>
                </div>
                <p>{item.content}</p>
                <small className="timestamp">{item.created_at}</small>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default App;
