# POD & GRN AI Auditor - VS Code Setup & Local Execution Guide

This repository contains the complete full-stack **POD (Proof of Delivery) & GRN (Goods Receipt Note) AI Audit Application**. It automatically analyzes invoice images and PDFs using Gemini AI, detects discrepancies (shortages, excess, damage, math errors, blurriness), and syncs results with Google Sheets or exports them to Excel.

---

## 📋 Prerequisites

Before running the project locally in VS Code, ensure you have the following installed on your machine:

1. **Node.js** (v18.x, v20.x, or later): [Download Node.js](https://nodejs.org/)
2. **Git**: [Download Git](https://git-scm.com/)
3. **VS Code**: [Download VS Code](https://code.visualstudio.com/)

---

## 🚀 Quick Start Guide in VS Code

### Step 1: Open Project in VS Code
1. Open **VS Code**.
2. Click **File > Open Folder...** and select this project directory.
3. Open the integrated terminal in VS Code (`Ctrl + ~` or `Cmd + ~` or **Terminal > New Terminal**).

### Step 2: Install Dependencies
In the VS Code terminal, run:
```bash
npm install
```

### Step 3: Configure Environment Variables
1. Create a `.env` file in the root directory of the project (copying from `.env.example`):
   ```bash
   cp .env.example .env
   ```
2. Open `.env` and add your **Gemini API Key**:
   ```env
   GEMINI_API_KEY="AIzaSyYourActualGeminiApiKeyHere"
   PORT=3000
   ```
   *(Get a free Gemini API key at [Google AI Studio](https://aistudio.google.com/app/apikey))*

### Step 4: Run Development Server
In the VS Code terminal, execute:
```bash
npm run dev
```

You will see output similar to:
```
Server running on http://localhost:3000
```

Open your browser and navigate to **`http://localhost:3000`**.

---

## 🛠️ Key Project Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Starts the full-stack server (Express backend + Vite HMR frontend) on port 3000 |
| `npm run build` | Compiles the React frontend into `dist/` and bundles server code into `dist/server.cjs` using `esbuild` |
| `npm run start` | Runs the compiled production server (`node dist/server.cjs`) |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |

---

## 📁 Key File & Directory Structure

```
├── server.ts                    # Main Express backend server & Gemini API proxy route (/api/analyze)
├── src/
│   ├── App.tsx                  # Main application UI & state controller
│   ├── components/
│   │   ├── InvoiceTable.tsx     # Reviewed/Pending POD invoice queue table
│   │   ├── BulkUploader.tsx     # File uploader & batch processor UI
│   │   ├── GoogleSheetSyncModal.tsx # Google Sheets live connector modal
│   │   └── InvoiceDetailModal.tsx # Discrepancy inspector & audit modal
│   ├── lib/
│   │   ├── firebase.ts          # Firebase Auth & Web client setup
│   │   └── googleSheets.ts      # Google Sheets API & GViz fallback connector
│   └── utils/
│       └── excelExport.ts       # Utility to export invoice data to formatted Excel (.xlsx)
├── package.json                 # Dependencies & scripts
└── .env                         # Local environment configuration
```

---

## 🔐 Google Sheets & Workspace Integration Setup

To sync data directly to Google Sheets:
1. Ensure your Google Sheet is shared as **"Anyone with the link can view"** (or edit).
2. Click **Link Google Sheet** inside the app UI.
3. Sign in with your Google account to authorize Google Workspace API access.
4. Paste your Google Sheet URL or Spreadsheet ID and click **Load Sheet Data**.
