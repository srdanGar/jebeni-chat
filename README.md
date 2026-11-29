# Durable Chat App

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/cloudflare/templates/tree/main/durable-chat-template)

![Template Preview](https://imagedelivery.net/wSMYJvS3Xw-n339CbDyDIA/da00d330-9a3b-40a2-e6df-b08813fb7200/public)

<!-- dash-content-start -->

With this template, you can deploy your own chat app to converse with other users in real-time. Going to the [demo website](https://durable-chat-template.templates.workers.dev) puts you into a unique chat room based on the ID in the url. Share that ID with others to chat with them! This is powered by [Durable Objects](https://developers.cloudflare.com/durable-objects/) and [PartyKit](https://www.partykit.io/).

## How It Works

Users are assigned their own chat room when they first visit the page, and can talk to others by sharing their room URL. When someone joins the chat room, a WebSocket connection is opened with a [Durable Object](https://developers.cloudflare.com/durable-objects/) that stores and synchronizes the chat history.

The Durable Object instance that manages the chat room runs in one location, and handles all incoming WebSocket connections. Chat messages are stored and retrieved using the [Durable Object SQL Storage API](https://developers.cloudflare.com/durable-objects/api/sql-storage/). When a new user joins the room, the existing chat history is retrieved from the Durable Object for that room. When a user sends a chat message, the message is stored in the Durable Object for that room and broadcast to all other users in that room via WebSocket connection. This template uses the [PartyKit Server API](https://docs.partykit.io/reference/partyserver-api/) to simplify the connection management logic, but could also be implemented using Durable Objects on their own.

<!-- dash-content-end -->

## Getting Started

Outside of this repo, you can start a new project with this template using [C3](https://developers.cloudflare.com/pages/get-started/c3/) (the `create-cloudflare` CLI):

```
npm create cloudflare@latest -- --template=cloudflare/templates/durable-chat-template
```

A live public deployment of this template is available at [https://durable-chat-template.templates.workers.dev](https://durable-chat-template.templates.workers.dev)

## Setup Steps

1. Install the project dependencies:

   ```bash
   npm install
   ```

2. **Configure Supabase** (for audio and image storage):
   - Follow the steps in [SUPABASE_SETUP.md](./SUPABASE_SETUP.md)
   - Get your Supabase anon key from Project Settings > API
   - Add it to `.env.local`:
     ```
     VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
     VITE_SUPABASE_ANON_KEY=your_anon_key_here
     ```

3. Start development:

   ```bash
   npm run dev
   ```

4. Deploy the project:

   ```bash
   npm run deploy
   ```

5. Monitor your worker:
   ```bash
   npx wrangler tail
   ```

## Features

### Chat administration

Sign in with an admin account, open **Menu → Manage chat** to access the admin console.
It includes user and message search, paginated history, ban/unban controls, deletion of
individual messages or all messages by an account, and history cleanup by age or in full.
Changes are synchronized to connected clients. Every admin endpoint checks the session
and administrator role on the server. Banning revokes an account's sessions; it does not
block anonymous guest access. Media deletion runs in the background and requires the
existing `SUPABASE_SERVICE_ROLE_KEY` Worker secret. Failed media cleanup is logged.

The existing `ADMIN_EMAILS` setting assigns admin roles at registration. This change
does not alter account provisioning or your Cloudflare environment variables.

To run the admin integration test, start a dedicated local server in one terminal:

```bash
npm run dev -- --ip 127.0.0.1 --port 8790 --local --persist-to .wrangler/admin-test-state --var ADMIN_EMAILS:admin-review@example.invalid
```

Then run `npm run test:admin` in a second terminal. The test creates synthetic accounts
and deletes test history in that isolated local state. It refuses remote URLs and ports
other than 8790.

### Chat features

- 💬 Real-time chat with WebSocket
- 🎤 Audio message recording and storage
- 🖼️ Image sharing
- 🏷️ Tag/mention users in messages
- 🗑️ Delete your own messages
- 🎨 Customizable user colors
- 👥 Active users panel
- 📊 Message history stored in Durable Objects SQL
