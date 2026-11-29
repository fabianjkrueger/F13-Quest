import express from "express";
import { env } from "./env.js";

const app = express();
app.use(express.json({ limit: "32kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, espresso: Boolean(env.espressoKey) });
});

app.listen(env.port, () => {
  console.log(`API server listening on http://localhost:${env.port}`);
});
