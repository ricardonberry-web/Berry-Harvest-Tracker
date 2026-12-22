import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { ChecklistModal } from "@/components/ChecklistModal";
import { ConfirmProvider } from "@/components/ConfirmProvider";
import { Layout } from "@/components/Layout";
import { Spinner } from "@/components/Spinner";
import { ScaleProvider } from "@/hooks/use-scale";
import { simulatorEnabled } from "@/lib/scale-simulator";
import { SessionContext, getStoredRole, clearRole } from "@/lib/session";
import LoginPage from "@/pages/LoginPage";
import WeighingPage from "@/pages/WeighingPage";

// The weighing page is the landing page and ships in the main bundle; the
// other pages are split out and fetched the first time they are opened.
const loadAttendance = () => import("@/pages/AttendancePage");
const loadRanking = () => import("@/pages/RankingPage");
const loadWorkers = () => import("@/pages/WorkersPage");
const AttendancePage = lazy(loadAttendance);
const RankingPage = lazy(loadRanking);
const WorkersPage = lazy(loadWorkers);
const NotFound = lazy(() => import("@/pages/not-found"));
// Test tool: only fetched when the simulator is switched on (?simulador=1).
const ScaleSimulatorPanel = lazy(() => import("@/components/ScaleSimulatorPanel"));

/** Warm the other pages while the browser is idle so tab switches are instant. */
function preloadPages() {
  const run = () => { void loadAttendance(); void loadRanking(); void loadWorkers(); };
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 2000);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <Suspense fallback={<div className="flex justify-center p-16"><Spinner /></div>}>
      <Switch>
        <Route path="/" component={WeighingPage} />
        <Route path="/attendance" component={AttendancePage} />
        <Route path="/ranking" component={RankingPage} />
        <Route path="/workers" component={WorkersPage} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  const [role, setRole] = useState<string | null>(() => {
    const stored = getStoredRole();
    if (stored) preloadPages();
    return stored;
  });

  const login = useCallback((next: string) => {
    preloadPages();
    setRole(next);
  }, []);

  const logout = useCallback(() => {
    clearRole();
    queryClient.clear();
    setRole(null);
  }, []);

  const session = useMemo(() => (role ? { role, logout } : null), [role, logout]);

  if (!session) {
    return <LoginPage onLogin={login} />;
  }

  return (
    <SessionContext.Provider value={session}>
      <QueryClientProvider client={queryClient}>
        <ConfirmProvider>
          <ScaleProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <ChecklistModal />
              <Layout>
                <Router />
              </Layout>
            </WouterRouter>
            {simulatorEnabled && (
              <Suspense fallback={null}>
                <ScaleSimulatorPanel />
              </Suspense>
            )}
            <Toaster />
          </ScaleProvider>
        </ConfirmProvider>
      </QueryClientProvider>
    </SessionContext.Provider>
  );
}

export default App;
