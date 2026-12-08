
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Login.css";
import { API_URLS } from "../api";

interface LoginResponse {
    message?: string;
    token?: string;
    username?: string;
    employee_id?: string;
    role?: string;
    detail?: string;
    error?: string;
}

function Login() {
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const navigate = useNavigate();

    const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        if (isSubmitting) return;

        setIsSubmitting(true);

        try {
            const response = await fetch(API_URLS.LOGIN, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    username: username.trim(),
                    password,
                }),
            });

            let data: LoginResponse;

            try {
                data = await response.json();
            } catch {
                throw new Error("Invalid response received from the server.");
            }

            console.log("Login response:", {
                success: response.ok,
                username: data.username,
                role: data.role,
                tokenReceived: !!data.token,
            });

            if (!response.ok) {
                alert(
                    data.detail ||
                    data.error ||
                    "Invalid username or password."
                );
                return;
            }

            // Validate the authentication token.
            const authToken =
                typeof data.token === "string"
                    ? data.token.trim()
                    : "";

            if (!authToken) {
                console.error(
                    "Login succeeded, but the server did not return a valid token."
                );

                alert(
                    "Login succeeded, but the authentication token was not received. Please contact the administrator."
                );

                return;
            }

            // Save authentication token.
            localStorage.setItem("token", authToken);

            // Verify that the token was saved.
            const savedToken = localStorage.getItem("token");

            console.log("Authentication check:", {
                tokenReceived: true,
                tokenSaved: !!savedToken,
                tokenLength: savedToken?.length || 0,
            });

            if (!savedToken || savedToken !== authToken) {
                alert(
                    "Unable to save your login session. Please try again."
                );
                return;
            }

            // Save user information.
            if (data.username) {
                localStorage.setItem("username", data.username);
            }

            if (data.employee_id) {
                localStorage.setItem("employee_id", data.employee_id);
            } else {
                localStorage.removeItem("employee_id");
            }

            if (data.role) {
                localStorage.setItem("role", data.role);
            }

            // Navigate only after authentication details are saved.
            navigate("/dashboard", { replace: true });

        } catch (error) {
            console.error("Login error:", error);

            alert(
                error instanceof Error
                    ? error.message
                    : "Unable to connect to Django server."
            );

        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="login-page">

            <div className="login-container">

                {/* Left Side */}
                <div className="login-left">

                    <div className="brand">
                        <div className="brand-icon">
                            PMS
                        </div>

                        <h1>CRUDOPS</h1>

                        <p>
                            Performance Management System
                        </p>
                    </div>

                    <div className="login-description">
                        <h2>Welcome Back!</h2>

                        <p>
                            Manage your employees, tasks, attendance,
                            leave and other office activities from one place.
                        </p>
                    </div>

                </div>

                {/* Right Side */}
                <div className="login-right">

                    <div className="login-box">

                        <h2>Login</h2>

                        <p className="login-subtitle">
                            Sign in to your account
                        </p>

                        <form onSubmit={handleLogin}>

                            {/* Username */}
                            <div className="login-form-group">

                                <label>Username</label>

                                <input
                                    type="text"
                                    placeholder="Enter your username"
                                    value={username}
                                    onChange={(e) =>
                                        setUsername(e.target.value)
                                    }
                                    autoComplete="username"
                                    required
                                    disabled={isSubmitting}
                                />

                            </div>

                            {/* Password */}
                            <div className="login-form-group">

                                <label>Password</label>

                                <input
                                    type="password"
                                    placeholder="Enter your password"
                                    value={password}
                                    onChange={(e) =>
                                        setPassword(e.target.value)
                                    }
                                    autoComplete="current-password"
                                    required
                                    disabled={isSubmitting}
                                />

                            </div>

                            {/* Forgot Password */}
                            <div className="login-options">

                                <label className="remember-me">
                                    <input type="checkbox" />
                                    Remember me
                                </label>

                                <button
                                    type="button"
                                    className="forgot-password"
                                    disabled={isSubmitting}
                                >
                                    Forgot Password?
                                </button>

                            </div>

                            {/* Login Button */}
                            <button
                                type="submit"
                                className="login-button"
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? "Signing in..." : "Login"}
                            </button>

                        </form>

                        <div className="login-footer">
                            <span>Office PMS</span>
                            <span>•</span>
                            <span>Secure Login</span>
                        </div>

                    </div>

                </div>

            </div>

        </div>
    );
}

export default Login;
