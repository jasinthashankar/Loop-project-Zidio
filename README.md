# LOOP — AI Customer-Feedback Intelligence Platform

> **Close the loop on customer feedback.**

LOOP centralizes scattered customer feedback from support tickets, app store reviews, surveys, sales calls, and community posts, transforming raw customer sentiment into evidence-backed intelligence and prioritized product decisions.

---

## 🧠 Hybrid RAG Architecture

```text
User Question
     │
     ▼
[ Tokenization & Stop-word Filtering ]
     │
     ▼
[ Dense Vector Embedding Generator ]
     │
     ├─────────────► [ Semantic Vector Cosine Similarity ] (65% weight)
     │                                    │
     ├─────────────► [ Lexical Term Matching Score ]     (35% weight)
     │                                    │
     ▼                                    ▼
[ Reciprocal Rank Fusion & Hybrid Candidate Reranking ]
     │
     ▼
[ Evidence Threshold & Refusal Cutoff Guardrail ]
     │
     ▼
[ Top 5 Evidence Items + Calculated Grounded Confidence ]
     │
     ▼
[ Server-Side Claude API Synthesis ]
     │
     ▼
Structured Response (Answer + Confidence + Cited Evidence)
```

---

## 🏗 Architecture & Stack

### Technology Stack
- **Frontend**: React 18, Vite, React Router v6, Tailwind CSS, Recharts, Lucide Icons, Axios
- **Backend**: Node.js, Express.js, JWT Authentication, bcryptjs, Zod, Multer, Helmet, CORS, Rate Limiting
- **Database**: MongoDB & Mongoose with workspace-scoped indexing and TF-IDF vector embeddings
- **AI Engine**: Anthropic Claude API (`aiService.js` provider abstraction) & Hybrid RAG Retrieval Engine (`retrievalService.js` & `embeddingService.js`)

---

## 🔒 Security & Multi-Tenancy Model

### Strict Workspace Isolation
- Every tenant document contains a `workspaceId` reference (`Workspace`, `User`, `Feedback`, `Theme`, `Report`, `Embedding`).
- The `workspaceId` is **never trusted** from request parameters, request bodies, or query parameters.
- It is derived strictly from the authenticated user's JWT token server-side (`req.workspaceId`).
- All database queries enforce `{ workspaceId: req.workspaceId }` at the controller layer.

### Server-Side Role-Based Access Control (RBAC)
- `ADMIN`: Full workspace management, member role assignments, feedback deletion, report generation, manual re-classification, AI tools.
- `ANALYST`: Feedback creation, status management, CSV import, channel simulation, theme creation, report generation, manual re-classification, AI tools.
- `VIEWER`: Read-only access to Dashboard, Feedback Inbox, Trends, Ask LOOP, and VoC Reports. Unauthorized modification requests return `403 Forbidden`.

---

## 🔑 Demo Credentials

| Role | Email | Password | Access Level |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@acme.com` | `Admin1234!` | Full Admin Rights, Member Role Management, Delete Access |
| **Analyst** | `analyst@acme.com` | `Analyst1234!` | Feedback Import, Simulation, Theme Creation, Reports |
| **Viewer** | `viewer@acme.com` | `Viewer1234!` | Read-Only Dashboards, Inbox, Trends, Ask LOOP |

---

## 🚀 Quick Start Guide

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **MongoDB**: Local MongoDB (`mongodb://127.0.0.1:27017/loop`) or MongoDB Atlas cluster

### 1. Backend Setup
```bash
cd server
npm install
```

Configure `server/.env`:
```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/loop
JWT_SECRET=your_super_secret_jwt_key
ANTHROPIC_API_KEY=sk-ant-api03-...
ANTHROPIC_MODEL=claude-sonnet-4-6
CLIENT_URL=http://localhost:5173
NODE_ENV=development
```

Run seed script (creates 1 workspace, 3 demo users, 11 themes, 132+ realistic feedback items with pre-computed vector embeddings):
```bash
npm run seed
```

Start backend development server:
```bash
npm run dev
```

### 2. Frontend Setup
```bash
cd client
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## 📡 API Reference

### Authentication
- `POST /api/auth/register` — Create new workspace and ADMIN user
- `POST /api/auth/login` — Authenticate and receive JWT token
- `GET  /api/auth/me` — Fetch authenticated user profile
- `POST /api/auth/logout` — Logout user session

### Feedback Management
- `GET    /api/feedback` — Paginated, filtered, searchable inbox
- `GET    /api/feedback/:id` — Retrieve single feedback item detail
- `POST   /api/feedback` — Create live feedback item (Triggers background AI classification)
- `PUT    /api/feedback/:id` — Update feedback status / themes / content / featureArea
- `DELETE /api/feedback/:id` — Delete feedback record (ADMIN only)
- `POST   /api/feedback/:id/reclassify` — Trigger manual AI re-classification
- `POST   /api/feedback/batch-classify` — Process all unclassified PENDING items
- `POST   /api/feedback/import` — CSV batch import (`file` field)
- `POST   /api/feedback/simulate` — Generate realistic demo feedback channels

### Dashboard & Analytics
- `GET /api/dashboard/summary` — Key stat cards (Total, Negative %, New This Week, Top Theme)
- `GET /api/dashboard/volume` — Daily ingestion volume over time
- `GET /api/dashboard/sentiment` — Sentiment distribution counts & average scores
- `GET /api/dashboard/themes` — Category breakdown
- `GET /api/dashboard/trends` — Period-over-period comparison & spike detection (`≥50%` growth)

### AI Intelligence & VoC Reports
- `POST /api/ask` — Grounded RAG Q&A with evidence retrieval, calculated confidence, and citations
- `POST /api/reports/generate` — Pre-computes factual statistics and generates VoC report
- `GET  /api/reports` — List past generated reports
- `GET  /api/reports/:id` — View full report narrative and underlying statistics
