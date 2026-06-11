require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");

const landRoutes = require("./routes/land");

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// API routes  ← before static/fallback
app.use("/api/land", landRoutes);

// Serve frontend static files
app.use(express.static(path.join(__dirname, "../frontend")));

// Serve webapp at /webapp
app.use("/webapp", express.static(path.join(__dirname, "../webapp")));

// Redirect root to webapp
app.get("/", (req, res) => {
  res.redirect("/webapp/");
});

// Fallback: serve index.html for any non-API route (SPA support)
app.get(/^(?!\/api).*$/, (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: "Internal server error", details: err.message });
});

app.listen(PORT, () => {
  console.log(`LandChain backend running on http://localhost:${PORT}`);
  console.log(`Network: ${process.env.SEPOLIA_RPC_URL ? "Sepolia" : "Localhost Hardhat"}`);
});
