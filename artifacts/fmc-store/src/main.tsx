import { createRoot } from "react-dom/client";
import App from "./App";
import "./fonts";
import "./index.css";

const mount = () => createRoot(document.getElementById("root")!).render(<App />);

// Clickable demo builds (VITE_DEMO=1) answer /api in the browser from sample data; normal builds never load it.
if (import.meta.env.VITE_DEMO === "1") {
  import("./demo/mock-api").then(({ installDemoApi }) => { installDemoApi(); mount(); });
} else {
  mount();
}
