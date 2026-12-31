import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { Shell } from "../components/Shell";
import { Alert, Button, Loading, Wordmark } from "../components/ui";
import { ChatPage } from "../features/chat/ChatPage";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { DocumentPage } from "../features/library/DocumentPage";
import { LibraryPage } from "../features/library/LibraryPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { errorText } from "../lib/api/client";
import { hasAccount, rememberAccount } from "../lib/known";
import { BackendGate } from "./BackendGate";
import { Door } from "./Door";
import { meQuery } from "./me";

const LandingPage = lazy(() =>
  import("../features/landing/LandingPage").then((m) => ({ default: m.LandingPage })),
);

function Session() {
  const me = useQuery(meQuery);

  if (me.isLoading) return <div className="p-8"><Loading /></div>;
  if (me.isError) {
    return (
      <div className="max-w-md space-y-4 p-8">
        <Alert>{errorText(me.error)}</Alert>
        <Button onClick={() => me.refetch()}>Tentar novamente</Button>
      </div>
    );
  }
  const user = me.data;
  if (user) rememberAccount();
  if (!user) return <Navigate to="/entrar" replace />;
  return (
    <Shell user={user}>
      <Routes>
        <Route path="/" element={<DashboardPage user={user} />} />
        <Route path="/biblioteca" element={<LibraryPage user={user} />} />
        <Route path="/biblioteca/:id" element={<DocumentPage user={user} />} />
        <Route path="/chat" element={<ChatPage user={user} />} />
        <Route path="/chat/:id" element={<ChatPage user={user} />} />
        <Route path="/configuracoes" element={<SettingsPage user={user} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}

export function App() {
  const { pathname } = useLocation();
  const client = useQueryClient();
  const known = Boolean(client.getQueryData(meQuery.queryKey));
  if (pathname === "/entrar") return <Door mode="login" />;
  if (pathname === "/cadastro") return <Door mode="register" />;
  // quem nunca entrou vê a apresentação na hora, sem esperar o servidor acordar
  if (pathname === "/" && !known && !hasAccount()) {
    return (
      <Suspense fallback={null}>
        <LandingPage />
      </Suspense>
    );
  }
  return (
    <BackendGate
      awake={known}
      wrap={(status) => (
        <main className="min-h-dvh px-6 py-16 md:px-16">
          <Wordmark className="text-2xl" />
          <div className="mt-6">{status}</div>
        </main>
      )}
    >
      <Session />
    </BackendGate>
  );
}
