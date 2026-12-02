import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes } from "react-router";
import { useAuth } from "@clerk/react";
import { Button } from "@heroui/react";
import { RefreshCwIcon, WifiOffIcon } from "lucide-react";
import { Toaster } from "react-hot-toast";
import { WallpaperProvider } from "./context/WallpaperContext";
import { ThemeProvider } from "./context/ThemeContext";
import PageLoader from "./components/PageLoader";
import { useAuthStore } from "./store/useAuthStore";
import { setTokenGetter } from "./lib/axios";

const ChatPage = lazy(() => import("./pages/ChatPage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));

function AuthConnectionError({ message, onRetry }) {
  return (
    <div className="flex h-dvh flex-col items-center justify-center bg-background px-6 text-center text-foreground">
      <div className="flex max-w-sm flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-6 shadow-lg">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-danger/15 text-danger">
          <WifiOffIcon className="size-6" aria-hidden />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-base font-semibold">Connection problem</h1>
          <p className="text-sm text-muted">{message}</p>
        </div>
        <Button variant="primary" size="sm" onPress={onRetry}>
          <RefreshCwIcon className="size-4" aria-hidden />
          Retry
        </Button>
      </div>
    </div>
  );
}

function App() {
  const { isSignedIn, isLoaded, getToken } = useAuth();

  const clearAuth = useAuthStore((state) => state.clearAuth);
  const checkAuth = useAuthStore((state) => state.checkAuth);
  const isCheckingAuth = useAuthStore((state) => state.isCheckingAuth);
  const authUser = useAuthStore((state) => state.authUser);
  const authError = useAuthStore((state) => state.authError);

  useEffect(() => {
    if (isLoaded) {
      setTokenGetter(getToken);
    }
  }, [isLoaded, getToken]);

  useEffect(() => {
    if (!isLoaded) return;

    if (isSignedIn) checkAuth();
    else clearAuth();
  }, [checkAuth, clearAuth, isLoaded, isSignedIn]);

  if (!isLoaded || (isSignedIn && isCheckingAuth)) return <PageLoader />;

  if (isSignedIn && !authUser && authError) {
    return (
      <ThemeProvider>
        <AuthConnectionError message={authError} onRetry={checkAuth} />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <WallpaperProvider>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={isSignedIn ? <ChatPage /> : <Navigate to="/auth" replace />} />
            <Route
              path="/auth"
              element={!isSignedIn ? <AuthPage /> : <Navigate to="/" replace />}
            />
            <Route path="*" element={<Navigate to={isSignedIn ? "/" : "/auth"} replace />} />
          </Routes>
        </Suspense>
        <Toaster
          position="top-center"
          toastOptions={{
            className: "!bg-surface !text-foreground !border !border-border !shadow-lg",
          }}
        />
      </WallpaperProvider>
    </ThemeProvider>
  );
}

export default App;
