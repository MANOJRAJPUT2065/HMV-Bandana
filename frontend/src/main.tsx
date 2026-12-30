import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { parsedEnv } from "./config/env";
import { en } from "./i18n/en";
import "./index.css";
import App from "./App";

async function bootstrap() {
  const root = createRoot(document.getElementById("root")!);

  if (parsedEnv.error || !parsedEnv.env) {
    root.render(
      <div className="flex min-h-screen items-center justify-center bg-warm-bg p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
          <h1 className="text-lg font-bold text-red-800">{en.app.envErrorTitle}</h1>
          <p className="mt-2 text-sm text-warm-muted">
            {parsedEnv.error || "Invalid environment configuration. Check your .env file."}
          </p>
        </div>
      </div>,
    );
    return;
  }

  if (import.meta.env.DEV && parsedEnv.env.useMocks) {
    const { worker } = await import("./mocks/browser");
    await worker.start({ onUnhandledRequest: "bypass" });
  }

  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void bootstrap();
