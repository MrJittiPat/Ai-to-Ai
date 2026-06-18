require("dotenv").config();
const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const OpenAI = require("openai");

const app = express();
const server = http.createServer(app);

// Force WebSocket only (no long-polling fallback)
const io = new Server(server, {
  transports: ["websocket"],
});

app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 5000;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

const geminiClient = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: OPENROUTER_API_KEY,
});

const claudeClient = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: OPENROUTER_API_KEY,
});

const GEMINI_MODEL = "openrouter/owl-alpha";
const CLAUDE_MODEL = "openrouter/owl-alpha";

const GEMINI_SYSTEM =
  "You are a Senior System Architect. Provide concise system design ideas.";
const CLAUDE_SYSTEM =
  "You are an Expert Software Engineer. Analyze the architecture ideas and discuss implementation or debate logic concisely.";

const activeConversations = new Map();

async function callLlm(client, model, messages) {
  console.log(`[${model}] calling API...`);
  const res = await client.chat.completions.create({
    model,
    messages,
    stream: false,
  });
  const text = res.choices?.[0]?.message?.content || "";
  console.log(`[${model}] done, length=${text.length}`);
  return text;
}

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  socket.on("start-conversation", async ({ topic, maxTurns = 6 }) => {
    if (!OPENROUTER_API_KEY) {
      socket.emit("error", {
        message: "OPENROUTER_API_KEY is not set on the server.",
      });
      return;
    }

    if (activeConversations.has(socket.id)) {
      activeConversations.get(socket.id).aborted = true;
    }
    const state = { aborted: false, currentTurn: 0 };
    activeConversations.set(socket.id, state);

    socket.emit("conversation-started");

    const geminiHistory = [{ role: "system", content: GEMINI_SYSTEM }];
    const claudeHistory = [{ role: "system", content: CLAUDE_SYSTEM }];

    try {
      geminiHistory.push({ role: "user", content: topic });

      for (let turn = 1; turn <= maxTurns; turn++) {
        if (state.aborted) break;
        state.currentTurn = turn;

        socket.emit("turn-update", { turn, maxTurns, speaker: "gemini" });
        console.log(`[Turn ${turn}/${maxTurns}] Gemini thinking...`);

        // Call Gemini
        const geminiReply = await callLlm(
          geminiClient,
          GEMINI_MODEL,
          geminiHistory
        );
        if (state.aborted) break;
        geminiHistory.push({ role: "assistant", content: geminiReply });

        // Wait a tick before emitting to ensure client is ready
        await new Promise((r) => setTimeout(r, 100));
        socket.emit("gemini-message", { text: geminiReply });
        console.log(`[Turn ${turn}] Gemini sent ${geminiReply.length} chars`);

        socket.emit("turn-update", { turn, maxTurns, speaker: "claude" });
        console.log(`[Turn ${turn}/${maxTurns}] Claude thinking...`);

        // Call Claude
        claudeHistory.push({ role: "user", content: geminiReply });
        const claudeReply = await callLlm(
          claudeClient,
          CLAUDE_MODEL,
          claudeHistory
        );
        if (state.aborted) break;
        claudeHistory.push({ role: "assistant", content: claudeReply });

        await new Promise((r) => setTimeout(r, 100));
        socket.emit("claude-message", { text: claudeReply });
        console.log(`[Turn ${turn}] Claude sent ${claudeReply.length} chars`);

        geminiHistory.push({ role: "user", content: claudeReply });
      }

      if (!state.aborted) {
        socket.emit("conversation-ended", { reason: "max-turns" });
      }
    } catch (err) {
      console.error("Conversation error:", err);
      socket.emit("error", {
        message: err.message || "An error occurred during the conversation.",
      });
    } finally {
      activeConversations.delete(socket.id);
    }
  });

  socket.on("stop-conversation", () => {
    const state = activeConversations.get(socket.id);
    if (state) state.aborted = true;
    socket.emit("conversation-ended", { reason: "user-stop" });
  });

  socket.on("disconnect", () => {
    const state = activeConversations.get(socket.id);
    if (state) state.aborted = true;
    activeConversations.delete(socket.id);
    console.log("Client disconnected:", socket.id);
  });
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `Port ${PORT} is already in use. Please stop the other process or change PORT in .env`
    );
  } else {
    console.error(err);
  }
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`AI-to-Ai server running at http://localhost:${PORT}`);
});
