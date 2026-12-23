import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { loadConfig } from "./config";
import "./styles.css";
import { App } from "./ui/App";

const config = await loadConfig();
createRoot(document.getElementById("root")!).render(<StrictMode><App config={config} /></StrictMode>);
