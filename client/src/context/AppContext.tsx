import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { checkSession, loginRequest, logoutRequest } from "../api";

export type ToastTone = "success" | "error" | "info";
export type AuthState = "checking" | "authenticated" | "unauthenticated";

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface AppContextValue {
  darkMode: boolean;
  toggleDarkMode: () => void;
  includeDemo: boolean;
  toggleIncludeDemo: () => void;
  dataVersion: number;
  bumpDataVersion: () => void;
  toasts: ToastItem[];
  pushToast: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: number) => void;
  authState: AuthState;
  username: string | null;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [darkMode, setDarkMode] = useState(true);
  const [includeDemo, setIncludeDemo] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [username, setUsername] = useState<string | null>(null);
  const nextIdRef = useRef(1);

  // Keep dark mode synced on <html> so the entire viewport, overscroll, and cards switch theme.
  // Held strictly in React state.
  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    let active = true;
    checkSession()
      .then((res) => {
        if (!active) return;
        setUsername(res.username);
        setAuthState("authenticated");
      })
      .catch(() => {
        if (!active) return;
        setUsername(null);
        setAuthState("unauthenticated");
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const toggleIncludeDemo = useCallback(() => {
    setIncludeDemo((prev) => !prev);
  }, []);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((prev) => prev + 1);
  }, []);

  // Auto-refresh live data when the browser tab regains focus (no manual reload needed).
  useEffect(() => {
    if (authState !== "authenticated") return;
    const onFocus = () => {
      setDataVersion((prev) => prev + 1);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setDataVersion((prev) => prev + 1);
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [authState]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, tone: ToastTone = "info") => {
      const id = nextIdRef.current++;
      setToasts((prev) => [...prev, { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3600);
    },
    [],
  );

  const signIn = useCallback(async (user: string, pass: string) => {
    const res = await loginRequest(user, pass);
    setUsername(res.username);
    setAuthState("authenticated");
  }, []);

  const signOut = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      setUsername(null);
      setAuthState("unauthenticated");
    }
  }, []);

  return (
    <AppContext.Provider
      value={{
        darkMode,
        toggleDarkMode,
        includeDemo,
        toggleIncludeDemo,
        dataVersion,
        bumpDataVersion,
        toasts,
        pushToast,
        dismissToast,
        authState,
        username,
        signIn,
        signOut,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppContext must be used inside AppProvider");
  }
  return ctx;
}
