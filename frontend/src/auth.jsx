import { createContext, useContext, useState } from "react";
import { Navigate } from "react-router-dom";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
  const signIn = ({ access_token, user }) => {
    localStorage.setItem("token", access_token);
    localStorage.setItem("user", JSON.stringify(user));
    setUser(user);
  };
  const signOut = () => {
    localStorage.clear();
    setUser(null);
  };
  return <Ctx.Provider value={{ user, signIn, signOut }}>{children}</Ctx.Provider>;
}

export function Protected({ children, staff = false }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (staff && user.role === "citizen") return <Navigate to="/" replace />;
  return children;
}
