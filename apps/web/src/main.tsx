import "@fontsource-variable/plus-jakarta-sans/index.css";
import "./style.css";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import Landing from "./Landing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { useLocation } from "react-router-dom";
const Auth = lazy(() => import("./Auth"));
const cache = new QueryClient();
// Keep restored history entries from painting another login's frozen workspace.
window.addEventListener("pagehide", () => {
  if (location.pathname.startsWith("/app")) document.body.hidden = true;
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted && document.body.hidden) location.reload();
});
function Router() {
  const { pathname } = useLocation();
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route
          path="*"
          element={
            <Auth key={pathname.startsWith("/app") ? "app" : pathname} />
          }
        />
      </Routes>
    </Suspense>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={cache}>
    <BrowserRouter>
      <Router />
    </BrowserRouter>
  </QueryClientProvider>,
);
