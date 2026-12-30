const API_BASE_URL = "http://localhost:5000/api";

async function request(endpoint, options = {}) {
  const token = localStorage.getItem("token");
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || "Something went wrong");
    error.status = response.status;
    throw error;
  }

  return data;
}

export function registerUser(username, password) {
  return request("/register", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export function loginUser(username, password) {
  return request("/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export function getAllUsers() {
  return request("/admin/users", {
    method: "GET",
  });
}

export function updateUserStatus(userId, status) {
  return request(`/admin/users/${userId}/status`, {
    method: "PUT",
    body: JSON.stringify({ status }),
  });
}

export function getUserData() {
  return request("/data", {
    method: "GET",
  });
}

export function createUserData(title, content) {
  return request("/data", {
    method: "POST",
    body: JSON.stringify({ title, content }),
  });
}

export function deleteUserData(itemId) {
  return request(`/data/${itemId}`, {
    method: "DELETE",
  });
}
