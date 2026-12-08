import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_URLS } from "../api";
import "./Login.css";
import "./ActivateEmployee.css";

function ActivateEmployee() {
    const navigate = useNavigate();

    const [activationToken, setActivationToken] = useState("");
    const [password, setPassword] = useState("");
    const [passwordConfirm, setPasswordConfirm] = useState("");

    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleActivate = async (e: React.FormEvent) => {
        e.preventDefault();

        setMessage("");
        setError("");

        if (!activationToken.trim()) {
            setError("Please enter your activation keyword.");
            return;
        }

        if (password !== passwordConfirm) {
            setError("Passwords do not match.");
            return;
        }

        if (password.length < 8) {
            setError("Password must contain at least 8 characters.");
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(API_URLS.ACTIVATE_EMPLOYEE, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    token: activationToken,
                    password: password,
                    password_confirm: passwordConfirm,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                setError(
                    data.error ||
                    data.detail ||
                    "Account activation failed."
                );
                return;
            }

            setMessage(
                data.message || "Account activated successfully."
            );

            setPassword("");
            setPasswordConfirm("");

        } catch (err) {
            setError("Unable to connect to the server.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-page">

            <div className="login-card">

                <h1>Activate Account</h1>

                <p>
                    Set your password to activate your employee account.
                </p>

                {message && (
                    <div
                        style={{
                            color: "green",
                            marginBottom: "15px",
                            fontWeight: "600",
                        }}
                    >
                        {message}
                    </div>
                )}

                {error && (
                    <div
                        style={{
                            color: "red",
                            marginBottom: "15px",
                            fontWeight: "600",
                        }}
                    >
                        {error}
                    </div>
                )}

                <form onSubmit={handleActivate}>

                    <div className="form-group">
                        <label>Activation Keyword</label>
                        <input
                            type="text"
                            value={activationToken}
                            onChange={(e) => setActivationToken(e.target.value)}
                            placeholder="Enter activation keyword"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Password</label>

                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter password"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Confirm Password</label>

                        <input
                            type="password"
                            value={passwordConfirm}
                            onChange={(e) =>
                                setPasswordConfirm(e.target.value)
                            }
                            placeholder="Confirm password"
                            required
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                    >
                        {loading ? "Activating..." : "Activate Account"}
                    </button>

                </form>

                {message && (
                    <button
                        type="button"
                        onClick={() => navigate("/")}
                        style={{
                            marginTop: "15px",
                            width: "100%",
                        }}
                    >
                        Go to Login
                    </button>
                )}

            </div>

        </div>
    );
}

export default ActivateEmployee;