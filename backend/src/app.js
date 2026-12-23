import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { errorHandler, notFound } from "./middleware/errorMiddleware.js";
import mealRoutes from "./routes/mealRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import groupRoutes from "./routes/groupRoutes.js";

const app = express();
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || env.frontendOrigins.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json());

app.get("/", (_req, res) => res.json({ status: "ok", service: "My Weekly Meals API" }));
app.get("/api", (_req, res) => res.json({ status: "ok", service: "My Weekly Meals API" }));
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/meals", mealRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/groups", groupRoutes);

app.use(notFound);
app.use(errorHandler);
export default app;
