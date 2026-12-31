import "@fontsource-variable/geist";
import "@fontsource-variable/schibsted-grotesk";
import { LookSwitch } from "./components/LookSwitch";
import { initLook } from "./lib/look";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./app/App";
import { createQueryClient } from "./app/queryClient";
import "./index.css";

const client = createQueryClient();

initLook();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <App />
        <LookSwitch />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
