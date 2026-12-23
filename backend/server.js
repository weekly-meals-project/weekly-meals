import app from "./src/app.js";
import { env } from "./src/config/env.js";

const server = app.listen(env.port, "0.0.0.0", () => {
  console.log(`API listening on 0.0.0.0:${env.port}/api`);
});
server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${env.port} is already in use. Set PORT in backend/.env to an available port.`);
  } else {
    console.error("Backend server failed to start:", error);
  }
  process.exitCode = 1;
});
