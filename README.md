# Chattr

A full-stack, real-time messaging application supporting direct and group conversations, presence tracking, typing indicators, delivery/read receipts, cursor-paginated history, full-text search, and rich media/file sharing.

<p align="center">
  <img src="frontend/public/chattr.png" alt="Chattr" width="600" />
</p>

---

## Capabilities

- **Real-Time Messaging & Reconnection**: Bidirectional Socket.io transport with automatic exponential-backoff reconnection, missed-message resynchronization on reconnect, and an offline/reconnecting status banner.
- **Direct & Group Conversations**: Create 1:1 chats or multi-member groups with admin controls (rename group, add/remove members, leave group) and automatic migration of legacy direct messages.
- **Presence & Typing Indicators**: Multi-tab socket tracking (`online` status across open sessions, persisted `lastSeen` timestamps on disconnect) and throttled real-time typing indicators.
- **Delivery & Read Receipts**: Per-message `sent`, `delivered`, and `read` state synchronization, unread conversation counters, and browser tab unread count badges.
- **Message Search & Pagination**: Global and in-conversation search across message text and attachment filenames (`GET /api/messages/search`), paired with cursor-based pagination and upward infinite scrolling that preserves viewport position.
- **Media & File Sharing**: Upload images, videos, audio, PDFs, office documents, text files, and `.zip` archives (up to 25 MB) via file picker or drag-and-drop, stored and delivered via ImageKit with zoomable image previews.
- **Notifications & Sound**: Browser Web Notifications when backgrounded, interactive in-app toast alerts for background threads, a notification chime, and toggleable mechanical keystroke audio.
- **Theming & Responsive Layout**: Light/dark mode, HeroUI accent theme presets, selectable backdrop wallpapers, and a mobile-first split-pane layout.
- **Authentication**: Managed via Clerk (`@clerk/react` and `@clerk/express`) with webhook synchronization (`/api/webhooks/clerk`) and automatic user sync fallback for local development.

---

## Tech Stack

### Frontend
- **Runtime & Build**: React 19, Vite 8, Tailwind CSS v4, HeroUI (`@heroui/react`)
- **State & Routing**: Zustand (with `persist`), React Router 8
- **Networking & Auth**: Axios, Socket.io Client, `@clerk/react`
- **Icons & Feedback**: Lucide React, `react-hot-toast`

### Backend
- **Runtime & Framework**: Node.js (ESM), Express 5, Socket.io
- **Database**: MongoDB with Mongoose 9
- **Uploads & Media**: Multer (memory storage, 25 MB limit), ImageKit (`@imagekit/nodejs`)
- **Authentication & Jobs**: `@clerk/express`, `@clerk/backend`, `cron`

---

## Project Structure

```text
Chattr/
├── backend/
│   ├── src/
│   │   ├── controllers/     # Auth, conversation, and message handlers
│   │   ├── lib/             # DB connection, Socket.io server, ImageKit, cron
│   │   ├── middleware/      # Clerk route protection and Multer upload filters
│   │   ├── models/          # User, Conversation, and Message schemas
│   │   ├── routes/          # Express route definitions (/api/auth, /conversations, /messages)
│   │   ├── seeds/           # Seed and cleanup scripts for development users
│   │   ├── webhooks/        # Clerk user lifecycle webhook handler
│   │   └── index.js         # Express + HTTP server entry point
│   └── package.json
├── frontend/
│   ├── public/              # Static assets, audio files, and wallpapers
│   ├── src/
│   │   ├── components/      # Auth, chat, theme, and wallpaper UI components
│   │   ├── context/         # Theme and wallpaper providers
│   │   ├── data/            # Theme presets and wallpaper catalog
│   │   ├── hooks/           # Media query, keyboard audio, and conversation selectors
│   │   ├── lib/             # Axios client, ImageKit URL transforms, notifications, utils
│   │   ├── pages/           # AuthPage and ChatPage
│   │   ├── store/           # Zustand auth/socket and chat stores
│   │   ├── styles/          # HeroUI theme preset overrides
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
└── Dockerfile               # Multi-stage monolith production build
```

---

## Local Development

### Prerequisites

- Node.js 22+
- MongoDB instance (local or Atlas)
- Clerk application keys
- ImageKit private key (required for file and media uploads)

### Environment Variables

Create `backend/.env`:

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | API and Socket.io port (defaults to `3000`) |
| `FRONTEND_URL` | No | Allowed CORS origin (defaults to `http://localhost:5173`) |
| `MONGO_URL` | Yes | MongoDB connection string (`MONGO_URI` is also accepted as fallback) |
| `CLERK_PUBLISHABLE_KEY` | Yes | Clerk publishable key for `@clerk/express` |
| `CLERK_SECRET_KEY` | Yes | Clerk secret key for `@clerk/express` |
| `CLERK_WEBHOOK_SIGNING_SECRET` | Production | Signing secret for `/api/webhooks/clerk` |
| `IMAGEKIT_PRIVATE_KEY` | For uploads | ImageKit private key for chat attachments |
| `NODE_ENV` | No | Set to `production` to enable the `/health` keep-alive cron job |

Create `frontend/.env`:

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | Yes | Clerk publishable key for `@clerk/react` |
| `VITE_API_URL` | No | Backend base URL (defaults to `http://<hostname>:3000/api` in dev, `/api` in production) |

### Install and Run

```bash
# 1. Install dependencies
npm --prefix backend install
npm --prefix frontend install --legacy-peer-deps

# 2. Start the backend server (nodemon)
npm --prefix backend run dev

# 3. Start the frontend dev server (Vite)
npm --prefix frontend run dev
```

### Verification & Seeding Commands

```bash
# Frontend lint and production build
npm --prefix frontend run lint
npm --prefix frontend run build

# Seed or clear sample development users
npm --prefix backend run db:seed
npm --prefix backend run db:clear
```

---

## API & Real-Time Reference

### REST Endpoints

All `/api/auth`, `/api/conversations`, and `/api/messages` routes require a valid Clerk session token.

- `GET /health` — Health check (`{ status: "ok" }`)
- `GET /api/auth/check` — Verify session and return synced user profile
- `POST /api/webhooks/clerk` — Clerk webhook (`user.created`, `user.updated`, `user.deleted`)
- `GET /api/conversations` — List user conversations with `lastMessage` and `unreadCount`
- `POST /api/conversations/direct/:userId` — Get or create a 1:1 conversation
- `POST /api/conversations/group` — Create a group conversation (`name`, `participantIds`)
- `PATCH /api/conversations/:id` — Rename group or add/remove members (admin only)
- `POST /api/conversations/:id/leave` — Leave a group conversation
- `GET /api/messages/users` — List all other users
- `GET /api/messages/search?q=&conversationId=` — Search messages and file attachments
- `GET /api/messages/:id?limit=30&cursor=&around=` — Fetch paginated messages for a conversation
- `POST /api/messages/send/:id` — Send text and/or `media` multipart upload
- `POST /api/messages/read/:conversationId` — Mark unread messages in a conversation as read

### Socket.io Events

- **Client -> Server**: `typing:start`, `typing:stop`, `messages:read`
- **Server -> Client**: `getOnlineUsers`, `userPresenceChanged`, `newMessage`, `message:status`, `typing:update`, `conversation:created`, `conversation:updated`, `conversation:removed`

---

## Docker Production Build

The root [Dockerfile](Dockerfile) builds the frontend SPA and bundles it into the Express server (`public/`), serving both the API and static client on port `3001`:

```bash
docker build \
  --build-arg VITE_CLERK_PUBLISHABLE_KEY=pk_live_... \
  -t chattr .

docker run -p 3001:3001 --env-file backend/.env chattr
```
