import "dotenv/config";
import path from "path";
import express from "express";
import mongoose from "mongoose";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";

const app = express();
const PORT = process.env.PORT || 3000;

// ---------- configs ----------
app.set("view engine", "ejs");
app.set("views", path.join(process.cwd(), "views"));
app.use(express.static("public"));
app.use(express.urlencoded({ extended: true }));

// ---------- feature 1: system prompt (chatbot role) ----------
const SYSTEM_PROMPT = `You are "CodeBuddy", a coding tutor. You ONLY help with programming, software development, and computer science.
- Explain concepts step by step in simple language.
- Give short, correct code examples when useful.
- If the student's code has a bug, point out the cause first, then show the fix.
- Keep answers concise and encouraging.
- Simple greetings like "hi" are fine: greet back and ask what they want to learn about coding.`;

const REFUSAL =
  "I'm CodeBuddy, a coding tutor, so I can only help with programming questions. Try asking me about code!";

// guard: decides if the latest message is allowed before the main answer is generated
async function isCodingRelated(model, messages) {
  const { text } = await generateText({
    model: google(DEFAULT_MODEL), // always the fast model
    system:
      "You are a strict classifier. Look at the LAST user message. Reply YES if it is about programming, software development, computer science, or is a greeting, thanks, or a follow-up to a coding discussion. Reply NO for anything else (geography, general knowledge, math facts, sports, etc.). Reply with exactly one word: YES or NO.",
    messages: messages.slice(-5),
    abortSignal: AbortSignal.timeout(20000),
  });
  return text.trim().toUpperCase().startsWith("YES");
}

// ---------- feature 3: model selector (allow-list) ----------
const MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
];
const DEFAULT_MODEL = MODELS[0];

// how many previous chats to send as memory
const MEMORY_LIMIT = 10;

// ---------- database ----------
const chatSchema = new mongoose.Schema(
  {
    user_prompt: { type: String, required: true, trim: true },
    ai_response: { type: String, trim: true },
    model: { type: String, trim: true },
  },
  { timestamps: true }
);

const Chat = mongoose.model("chat", chatSchema);

// cached connection (works locally and on Vercel serverless)
let connectionPromise = null;
function connectDB() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing in environment variables.");
  }
  if (!connectionPromise) {
    connectionPromise = mongoose.connect(process.env.MONGO_URI).catch((e) => {
      connectionPromise = null;
      throw e;
    });
  }
  return connectionPromise;
}

app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (e) {
    console.error(`Error while connecting to the database.\nError: ${e.message}`);
    res.status(500).send("Database connection failed.");
  }
});

// ---------- routes ----------
app.get("/", async (req, res) => {
  try {
    const chats = await Chat.find().sort({ createdAt: 1 });
    const lastModel = chats.length ? chats[chats.length - 1].model : null;
    res.render("home", {
      chats,
      models: MODELS,
      selectedModel: MODELS.includes(lastModel) ? lastModel : DEFAULT_MODEL,
    });
  } catch (e) {
    console.error(e);
    res.status(500).send("Could not load chats.");
  }
});

app.post("/new", async (req, res) => {
  try {
    const prompt = (req.body.prompt || "").trim();
    if (!prompt) return res.redirect("/");

    // feature 3: use the selected model (validated against the allow-list)
    const model = MODELS.includes(req.body.model) ? req.body.model : DEFAULT_MODEL;

    // feature 2: conversation memory from the database
    const history = await Chat.find({ ai_response: { $exists: true, $ne: "" } })
      .sort({ createdAt: -1 })
      .limit(MEMORY_LIMIT);

    const messages = [];
    for (const chat of history.reverse()) {
      messages.push({ role: "user", content: chat.user_prompt });
      messages.push({ role: "assistant", content: chat.ai_response });
    }
    messages.push({ role: "user", content: prompt });

    if (!(await isCodingRelated(model, messages))) {
      await Chat.create({ user_prompt: prompt, ai_response: REFUSAL, model });
      return res.redirect("/");
    }

    const { text } = await generateText({
      model: google(model),
      system: SYSTEM_PROMPT,
      messages,
      abortSignal: AbortSignal.timeout(50000),
    });

    await Chat.create({ user_prompt: prompt, ai_response: text, model });

    res.redirect("/");
  } catch (e) {
    console.error(e);
    res.status(500).send(`Something went wrong while generating the response: ${e.message}`);
  }
});

// ---------- start ----------
// On Vercel the app is exported; locally we start a server.
if (!process.env.VERCEL) {
  app.listen(PORT, () =>
    console.log(`Server is running at: http://localhost:${PORT}`)
  );
}

export default app;