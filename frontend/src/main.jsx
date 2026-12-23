import { createRoot } from "react-dom/client";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import { RouterProvider } from "./router";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/ui.css";
import "./styles/layout.css";
import "./styles/pages.css";
import "./styles/cal.css";
import "./styles/admin.css";
import "./styles/landing.css"; // photo hero, glass navbar, new login layout (loaded last on purpose)

createRoot(document.getElementById("root")).render(
  <RouterProvider>
    <AuthProvider>
      <App />
    </AuthProvider>
  </RouterProvider>,
);
