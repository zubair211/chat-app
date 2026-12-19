CodeBuddy – AI Chat App

A chat app where you talk to an AI coding tutor. Built for WAD Task 4.

Features

• System prompt: the chatbot has a role (friendly coding tutor).
• Conversation memory: the last 10 chats are loaded from MongoDB and sent with each new prompt, so the AI remembers the conversation.
• Model selector: a dropdown on the home page lets you choose the Gemini model used for each response.
• Chat history is saved in MongoDB.

Tech Stack

• Node.js, Express
• EJS (views)
• MongoDB with Mongoose
• Vercel AI SDK (ai, @ai-sdk/google) with Google Gemini
• Deployed on Vercel

Environment Variables

Names only (see .env.example):

• MONGO_URI
• GOOGLE_GENERATIVE_AI_API_KEY

Run Locally

Repo link : https://github.com/zubair211/chat-app.git
cd chat-app
npm install
cp .env.example .env # then fill in your own values
npm run dev

Open http://localhost:3000

Live Link

https://chat-app-zeta-henna-26.vercel.app
