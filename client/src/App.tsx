import type { ReactNode } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from "framer-motion";
import { Layout } from "./components/Layout";
import { AppProvider, useAppContext } from "./context/AppContext";
import { AuditLogPage } from "./pages/AuditLogPage";
import { AutomationPage } from "./pages/AutomationPage";
import { BatchCheckingPage } from "./pages/BatchCheckingPage";
import { CaseReviewPage } from "./pages/CaseReviewPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DataLibraryPage } from "./pages/DataLibraryPage";
import { LoginPage } from "./pages/LoginPage";
import { NewCasePage } from "./pages/NewCasePage";
import { PairedLabPage } from "./pages/PairedLabPage";
import { QueuePage } from "./pages/QueuePage";

function PageTransition({ children }: { children: ReactNode }) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
      transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2 }}
    >
      {children}
    </motion.div>
  );
}

function AnimatedRoutes() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route
          path="/"
          element={
            <PageTransition>
              <DashboardPage />
            </PageTransition>
          }
        />
        <Route
          path="/new"
          element={
            <PageTransition>
              <NewCasePage />
            </PageTransition>
          }
        />
        <Route
          path="/batch"
          element={
            <PageTransition>
              <BatchCheckingPage />
            </PageTransition>
          }
        />
        <Route
          path="/cases/:id"
          element={
            <PageTransition>
              <CaseReviewPage />
            </PageTransition>
          }
        />
        <Route
          path="/queue"
          element={
            <PageTransition>
              <QueuePage />
            </PageTransition>
          }
        />
        <Route
          path="/lab"
          element={
            <PageTransition>
              <PairedLabPage />
            </PageTransition>
          }
        />
        <Route
          path="/automation"
          element={
            <PageTransition>
              <AutomationPage />
            </PageTransition>
          }
        />
        <Route
          path="/library"
          element={
            <PageTransition>
              <DataLibraryPage />
            </PageTransition>
          }
        />
        <Route
          path="/audit"
          element={
            <PageTransition>
              <AuditLogPage />
            </PageTransition>
          }
        />
      </Routes>
    </AnimatePresence>
  );
}

function AppShell() {
  const { authState, darkMode } = useAppContext();

  if (authState === "checking") {
    return (
      <div className={darkMode ? "dark" : ""}>
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
          Checking session...
        </div>
      </div>
    );
  }

  if (authState === "unauthenticated") {
    return <LoginPage />;
  }

  return (
    <Layout>
      <AnimatedRoutes />
    </Layout>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </AppProvider>
    </MotionConfig>
  );
}
