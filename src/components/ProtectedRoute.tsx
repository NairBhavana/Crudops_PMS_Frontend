import { Navigate, Outlet } from "react-router-dom";
import { isLoggedIn } from "../api";

interface ProtectedRouteProps {
    allowedRoles?: string[];
}

function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
    const role = localStorage.getItem("role");

    if (!isLoggedIn()) {
        return <Navigate to="/" replace />;
    }

    if (allowedRoles && (!role || !allowedRoles.includes(role))) {
        return <Navigate to="/" replace />;
    }

    return <Outlet />;
}

export default ProtectedRoute;