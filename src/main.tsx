import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./theme.css";
const queryClient = new QueryClient();
createRoot(document.getElementById("root")!).render(
  <StrictMode><QueryClientProvider client={queryClient}><App /></QueryClientProvider></StrictMode>,
);

if ("serviceWorker" in navigator) {
  // Register immediately, not on window load: the pose-model preload
  // starts from the home screen and its downloads must land in the
  // persistent pose cache from the very first visit.
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
}
