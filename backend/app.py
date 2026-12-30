import os
import datetime
from pathlib import Path
from functools import wraps
from typing import Any, Callable
from dotenv import load_dotenv
from flask import Flask, Response, request, jsonify
from flask_cors import CORS
import mysql.connector
from werkzeug.security import generate_password_hash, check_password_hash
import jwt

load_dotenv(Path(__file__).resolve().parent / ".env")

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
if not JWT_SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY environment variable is not set.")

app = Flask(__name__)
CORS(app)
app.config["SECRET_KEY"] = JWT_SECRET_KEY

DB_CONFIG: dict[str, str | int] = {
    "host": os.environ.get("DB_HOST", "localhost"),
    "port": int(os.environ.get("DB_PORT", "3306")),
    "user": os.environ.get("DB_USER", "root"),
    "password": os.environ["DB_PASSWORD"],
    "database": os.environ.get("DB_NAME", "bavya_demo_db"),
}


def get_db_connection() -> Any:
    return mysql.connector.connect(**DB_CONFIG)


def init_db() -> None:
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(100) NOT NULL UNIQUE,
            password_hash VARCHAR(255) NOT NULL,
            role ENUM('admin', 'user') NOT NULL DEFAULT 'user',
            status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )

    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS user_data (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            title VARCHAR(150) NOT NULL,
            content TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
        """
    )

    cursor.execute("SELECT id FROM users WHERE username = %s", ("bavya",))
    admin_exists = cursor.fetchone()
    if not admin_exists:
        admin_password = os.environ.get("ADMIN_PASSWORD")
        if not admin_password:
            cursor.close()
            conn.close()
            raise RuntimeError(
                "ADMIN_PASSWORD environment variable is required to seed the admin user."
            )
        admin_password_hash = generate_password_hash(admin_password)
        cursor.execute(
            """
            INSERT INTO users (username, password_hash, role, status)
            VALUES (%s, %s, %s, %s)
            """,
            ("bavya", admin_password_hash, "admin", "approved"),
        )

    conn.commit()
    cursor.close()
    conn.close()


def token_required(
    f: Callable[..., tuple[Response, int]]
) -> Callable[..., tuple[Response, int]]:
    @wraps(f)
    def decorated(*args: Any, **kwargs: Any) -> tuple[Response, int]:
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"message": "Authorization token is missing"}), 401

        token = auth_header.split(" ")[1]
        try:
            payload = jwt.decode(
                token, app.config["SECRET_KEY"], algorithms=["HS256"]
            )
        except jwt.ExpiredSignatureError:
            return jsonify({"message": "Session expired, please login again"}), 401
        except jwt.InvalidTokenError:
            return jsonify({"message": "Invalid token"}), 401

        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT id, username, role, status FROM users WHERE id = %s",
            (payload["user_id"],),
        )
        current_user = cursor.fetchone()
        cursor.close()
        conn.close()

        if not current_user:
            return jsonify({"message": "User not found"}), 401

        return f(current_user, *args, **kwargs)

    return decorated


@app.route("/api/register", methods=["POST"])
def register() -> tuple[Response, int]:
    data = request.get_json() or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    if not username or not password:
        return jsonify({"message": "Username and password are required"}), 400

    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    cursor.execute("SELECT id FROM users WHERE username = %s", (username,))
    if cursor.fetchone():
        cursor.close()
        conn.close()
        return jsonify({"message": "Username already exists"}), 409

    password_hash = generate_password_hash(password)
    cursor.execute(
        """
        INSERT INTO users (username, password_hash, role, status)
        VALUES (%s, %s, 'user', 'pending')
        """,
        (username, password_hash),
    )
    conn.commit()
    cursor.close()
    conn.close()

    return (
        jsonify({"message": "Registration successful. Waiting for admin approval."}),
        201,
    )


@app.route("/api/login", methods=["POST"])
def login() -> tuple[Response, int]:
    data = request.get_json() or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    if not username or not password:
        return jsonify({"message": "Username and password are required"}), 400

    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    cursor.execute(
        "SELECT id, username, password_hash, role, status FROM users WHERE username = %s",
        (username,),
    )
    user = cursor.fetchone()
    cursor.close()
    conn.close()

    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"message": "Invalid username or password"}), 401

    if user["status"] == "pending":
        return jsonify({"message": "Your account is pending admin approval."}), 403

    if user["status"] == "rejected":
        return jsonify({"message": "Your account has been rejected by admin."}), 403

    token = jwt.encode(
        {
            "user_id": user["id"],
            "role": user["role"],
            "exp": datetime.datetime.now(datetime.timezone.utc)
            + datetime.timedelta(hours=12),
        },
        app.config["SECRET_KEY"],
        algorithm="HS256",
    )

    return (
        jsonify(
            {
                "token": token,
                "user": {
                    "id": user["id"],
                    "username": user["username"],
                    "role": user["role"],
                    "status": user["status"],
                },
            }
        ),
        200,
    )


@app.route("/api/admin/users", methods=["GET"])
@token_required
def get_all_users(current_user: dict[str, Any]) -> tuple[Response, int]:
    if current_user["role"] != "admin":
        return jsonify({"message": "Admin access required"}), 403

    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    cursor.execute(
        """
        SELECT id, username, role, status, created_at
        FROM users
        WHERE role = 'user'
        ORDER BY created_at DESC
        """
    )
    users = cursor.fetchall()
    cursor.close()
    conn.close()

    for user in users:
        user["created_at"] = str(user["created_at"])

    return jsonify({"users": users}), 200


@app.route("/api/admin/users/<int:user_id>/status", methods=["PUT"])
@token_required
def update_user_status(current_user: dict[str, Any], user_id: int) -> tuple[Response, int]:
    if current_user["role"] != "admin":
        return jsonify({"message": "Admin access required"}), 403

    data = request.get_json() or {}
    new_status = data.get("status")
    if new_status not in ("approved", "rejected"):
        return jsonify({"message": "Status must be 'approved' or 'rejected'"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "UPDATE users SET status = %s WHERE id = %s AND role = 'user'",
        (new_status, user_id),
    )
    conn.commit()
    updated_rows = cursor.rowcount
    cursor.close()
    conn.close()

    if updated_rows == 0:
        return jsonify({"message": "User not found"}), 404

    return jsonify({"message": f"User {new_status} successfully"}), 200


@app.route("/api/data", methods=["GET"])
@token_required
def get_user_data(current_user: dict[str, Any]) -> tuple[Response, int]:
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    cursor.execute(
        """
        SELECT id, title, content, created_at
        FROM user_data
        WHERE user_id = %s
        ORDER BY created_at DESC
        """,
        (current_user["id"],),
    )
    items = cursor.fetchall()
    cursor.close()
    conn.close()

    for item in items:
        item["created_at"] = str(item["created_at"])

    return jsonify({"items": items}), 200


@app.route("/api/data", methods=["POST"])
@token_required
def create_user_data(current_user: dict[str, Any]) -> tuple[Response, int]:
    data = request.get_json() or {}
    title = (data.get("title") or "").strip()
    content = (data.get("content") or "").strip()

    if not title or not content:
        return jsonify({"message": "Title and content are required"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO user_data (user_id, title, content)
        VALUES (%s, %s, %s)
        """,
        (current_user["id"], title, content),
    )
    conn.commit()
    new_id = cursor.lastrowid
    cursor.close()
    conn.close()

    return jsonify({"message": "Data saved successfully", "id": new_id}), 201


@app.route("/api/data/<int:item_id>", methods=["DELETE"])
@token_required
def delete_user_data(current_user: dict[str, Any], item_id: int) -> tuple[Response, int]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "DELETE FROM user_data WHERE id = %s AND user_id = %s",
        (item_id, current_user["id"]),
    )
    conn.commit()
    deleted_rows = cursor.rowcount
    cursor.close()
    conn.close()

    if deleted_rows == 0:
        return jsonify({"message": "Item not found"}), 404

    return jsonify({"message": "Item deleted"}), 200


if __name__ == "__main__":
    init_db()
    app.run(debug=True, port=5000)
