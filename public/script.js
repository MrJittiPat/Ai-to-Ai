// AI-to-Ai frontend — plain DOM terminals with Socket.io
(function () {
  "use strict";

  const socket = io({ transports: ["websocket"] });

  // ---------- DOM refs ----------
  const geminiEl = document.getElementById("gemini");
  const claudeEl = document.getElementById("claude");
  const topicInput = document.getElementById("topic");
  const turnsInput = document.getElementById("turns");
  const startBtn = document.getElementById("startBtn");
  const stopBtn = document.getElementById("stopBtn");
  const clearBtn = document.getElementById("clearBtn");
  const turnIndicator = document.getElementById("turnIndicator");
  const geminiStatus = document.getElementById("geminiStatus");
  const claudeStatus = document.getElementById("claudeStatus");

  function setRunning(running) {
    startBtn.disabled = running;
    stopBtn.disabled = !running;
    topicInput.disabled = running;
    turnsInput.disabled = running;
  }

  function setStatus(el, text, cls) {
    el.textContent = text;
    el.className = "status" + (cls ? " " + cls : "");
  }

  function appendMessage(container, text, cls, label) {
    const div = document.createElement("div");
    div.className = "msg-" + cls;

    const labelSpan = document.createElement("span");
    labelSpan.className = "msg-label";
    labelSpan.textContent = label + " — " + new Date().toLocaleTimeString("th-TH");

    const textNode = document.createTextNode(text);

    div.appendChild(labelSpan);
    div.appendChild(textNode);
    container.appendChild(div);

    // Auto-scroll to bottom
    container.scrollTop = container.scrollHeight;
    console.log("Appended " + label + ": " + text.length + " chars");
  }

  function clearTerminals() {
    geminiEl.innerHTML = "";
    claudeEl.innerHTML = "";
  }

  // ---------- socket events ----------
  socket.on("connect", () => {
    turnIndicator.textContent = "Connected — ready to start";
    console.log("Socket connected");
  });

  socket.on("disconnect", () => {
    turnIndicator.textContent = "Disconnected";
    setRunning(false);
    console.log("Socket disconnected");
  });

  socket.on("connect_error", (err) => {
    console.error("Connect error:", err.message);
    turnIndicator.textContent = "Connection error — restart server?";
  });

  socket.on("error", ({ message }) => {
    turnIndicator.textContent = "[Error] " + message;
    setRunning(false);
  });

  socket.on("conversation-started", () => {
    clearTerminals();
    setRunning(true);
    setStatus(geminiStatus, "active", "active");
    setStatus(claudeStatus, "idle", "");
    turnIndicator.textContent = "Conversation started…";
  });

  socket.on("turn-update", ({ turn, maxTurns, speaker }) => {
    turnIndicator.textContent =
      "Turn " +
      turn +
      "/" +
      maxTurns +
      " — " +
      (speaker === "gemini" ? "Gemini thinking…" : "Claude thinking…");
    if (speaker === "gemini") {
      setStatus(geminiStatus, "active", "active");
      setStatus(claudeStatus, "idle", "");
    } else {
      setStatus(geminiStatus, "idle", "");
      setStatus(claudeStatus, "active", "active");
    }
  });

  socket.on("gemini-message", ({ text }) => {
    console.log("Received gemini-message:", text.length, "chars");
    appendMessage(geminiEl, "\n" + text + "\n", "gemini", "Gemini");
  });

  socket.on("claude-message", ({ text }) => {
    console.log("Received claude-message:", text.length, "chars");
    appendMessage(claudeEl, "\n" + text + "\n", "claude", "Claude");
  });

  socket.on("conversation-ended", ({ reason }) => {
    setRunning(false);
    setStatus(geminiStatus, "done", "done");
    setStatus(claudeStatus, "done", "done");
    if (reason === "user-stop") {
      turnIndicator.textContent = "Conversation stopped by user.";
    } else {
      turnIndicator.textContent = "Conversation ended (max turns reached).";
    }
  });

  // ---------- button handlers ----------
  startBtn.addEventListener("click", () => {
    const topic = topicInput.value.trim();
    if (!topic) {
      turnIndicator.textContent = "Please enter a starting topic.";
      return;
    }
    const maxTurns = Math.max(
      1,
      Math.min(20, parseInt(turnsInput.value, 10) || 6)
    );
    socket.emit("start-conversation", { topic, maxTurns });
  });

  stopBtn.addEventListener("click", () => {
    socket.emit("stop-conversation");
  });

  clearBtn.addEventListener("click", () => {
    clearTerminals();
    turnIndicator.textContent = "Cleared — ready";
    setStatus(geminiStatus, "idle", "");
    setStatus(claudeStatus, "idle", "");
  });

  topicInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !startBtn.disabled) {
      startBtn.click();
    }
  });
})();
