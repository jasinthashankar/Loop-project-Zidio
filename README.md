# LOOP — AI Customer-Feedback Intelligence Platform

> **Close the loop on customer feedback.**

LOOP centralizes scattered customer feedback from support tickets, app store reviews, surveys, sales calls, and community posts, transforming raw customer sentiment into evidence-backed intelligence and prioritized product decisions.

---

## 🧠 Genuine Pretrained Semantic Hybrid RAG Architecture

```text
User Question (e.g., "Why are users struggling to get started?")
     │
     ▼
[ Pretrained Sentence Transformer Engine ]
 (Xenova/all-MiniLM-L6-v2 — 384-dimensional dense float vector)
     │
     ▼
[ Workspace & Quality Filter ]
 (aiStatus: ANALYZED / PENDING & workspaceId = req.workspaceId)
     │
     ├─────────────► [ Semantic Vector Cosine Similarity ] (70% weight)
     │                                    │
     ├─────────────► [ Lexical TF-IDF Term Relevance ]    (30% weight)
     │                                    │
     ▼                                    ▼
[ Hybrid Candidate Score Blending & Reranking ]
     │
     ▼
[ RAG Refusal Cutoff Guardrail ]
 (If maxScore < 0.18 threshold -> Return 0 items & Refusal Response)
     │
     ▼
[ Top 5 Evidence Items + Backend-Calculated Retrieval Confidence ]
     │
     ▼
[ Server-Side Claude API Synthesis ]
     │
     ▼
Structured Grounded Response (Answer + Confidence + Cited Evidence)
```

---

## 🏗 Architecture & Stack

### Technology Stack
- **Frontend**: React 18, Vite, React Router v6, Tailwind CSS, Recharts, Lucide Icons, Axios
- **Backend**: Node.js, Express.js, JWT Authentication, bcryptjs, Zod, Multer, Helmet, CORS, Rate Limiting
- **Database**: MongoDB & Mongoose with workspace-scoped indexing and 384-dim vector embeddings
- **Local Pretrained Embedding Model**: HuggingFace `@xenova/transformers` (`Xenova/all-MiniLM-L6-v2` 384-dim sentence model) running locally in Node.js with zero API keys or external dependencies
- **AI Synthesis Engine**: Anthropic Claude API (`aiService.js` provider abstraction) & Hybrid RAG Engine (`retrievalService.js` & `embeddingService.js`)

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
SEMANTIC_WEIGHT=0.70
LEXICAL_WEIGHT=0.30
CLIENT_URL=http://localhost:5173
NODE_ENV=development
```

Run seed script (creates 1 workspace, 3 demo users, 11 themes, 132+ realistic feedback items with pre-computed 384-dim pretrained sentence embeddings):
```bash
npm run seed
```

Start backend development server:
```bash
npm run dev
```

### 2. Backfill Embeddings (Optional)
To backfill pretrained sentence embeddings for any un-embedded feedback records across workspaces:
```bash
npm run embeddings:backfill
```

### 3. RAG Semantic Evaluation Test Suite
To evaluate semantic vector similarity, paraphrased intent matching, hybrid reranking, refusal guardrails, and workspace isolation directly against MongoDB:
```bash
node testRetrievalDirect.js
```

### 4. Frontend Setup
```bash
cd client
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.
