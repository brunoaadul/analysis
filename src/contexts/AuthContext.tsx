import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { User, UserRole } from "@/types";
import { API_ENDPOINTS } from "@/config/api";
import { DEMO_USER } from "@/demo/demoData";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  signup: (email: string, password: string, name: string) => Promise<void>;
  hasPermission: (requiredRole: UserRole) => boolean;
  isDemoMode: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const enteredDemoLink = location.pathname === "/demo" ||
      new URLSearchParams(location.search).get("demo") === "1";
    const demoSession = enteredDemoLink ||
      window.sessionStorage.getItem("cerealsplace-demo-session") === "true";

    if (demoSession) {
      window.sessionStorage.setItem("cerealsplace-demo-session", "true");
      setIsDemoMode(true);
      setUser(DEMO_USER);
      setIsLoading(false);
    }
  }, [location.pathname, location.search]);

  // Check session status on component mount
  useEffect(() => {
    if (location.pathname === "/demo" ||
        new URLSearchParams(location.search).get("demo") === "1" ||
        window.sessionStorage.getItem("cerealsplace-demo-session") === "true") {
      return;
    }

    const verifySession = async () => {
      try {
        const response = await fetch(API_ENDPOINTS.AUTH.VERIFY_SESSION, {
          method: 'GET',
          credentials: 'include'
        });

        if (response.ok) {
          const userData = await response.json();
          setUser(userData);
        } else {
          // If verification fails, clear session storage
          setUser(null);
        }
      } catch (error) {
        console.error('Session verification failed:', error);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    verifySession();
  }, [location.pathname, location.search]);

  const login = async (email: string, password: string) => {
    if (isDemoMode) {
      setUser(DEMO_USER);
      return;
    }
    setIsLoading(true);
    try {
      const response = await fetch(API_ENDPOINTS.AUTH.LOGIN, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const userData = await response.json();
      
      setUser(userData);
    } finally {
      setIsLoading(false);
    }
  };

  const signup = async (email: string, password: string, name: string) => {
    if (isDemoMode) {
      setUser({ ...DEMO_USER, id: `demo-user-${Date.now()}`, email, name, role: "user" });
      return;
    }
    setIsLoading(true);
    try {
      const response = await fetch(API_ENDPOINTS.AUTH.REGISTER, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ email, password, name }),
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const userData = await response.json();
      
      setUser(userData);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    if (isDemoMode) {
      window.sessionStorage.removeItem("cerealsplace-demo-session");
      setIsDemoMode(false);
      setUser(null);
      return;
    }
    try {
      // Call logout endpoint (mostly for logging purposes)
      await fetch(API_ENDPOINTS.AUTH.LOGOUT, {
        method: 'POST',
        credentials: 'include'
      });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setUser(null);
    }
  };

  const hasPermission = (requiredRole: UserRole): boolean => {
    if (!user) return false;

    const roles: Record<UserRole, number> = {
      admin: 3,
      manager: 2,
      user: 1
    };

    return roles[user.role] >= roles[requiredRole];
  };

  const value = {
    user,
    isLoading,
    login,
    logout,
    signup,
    hasPermission,
    isDemoMode
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
