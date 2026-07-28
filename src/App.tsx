import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  FileSpreadsheet, 
  Layers, 
  CheckCircle, 
  AlertTriangle, 
  HelpCircle, 
  TrendingUp, 
  ShieldCheck, 
  ReceiptIndianRupee,
  Activity,
  Download,
  Laptop,
  Smartphone,
  Apple,
  Monitor,
  Globe
} from "lucide-react";
import { QueueItem, ExtractedInvoice, SAMPLE_TEMPLATES } from "./types";
import BulkUploader from "./components/BulkUploader";
import InvoiceTable from "./components/InvoiceTable";
import InvoiceDetailModal from "./components/InvoiceDetailModal";
import GoogleSheetSyncModal from "./components/GoogleSheetSyncModal";
import { exportInvoicesToExcel } from "./utils/excelExport";

export default function App() {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<QueueItem | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [apiConfigError, setApiConfigError] = useState<string | null>(null);
  const [installerTab, setInstallerTab] = useState<"windows" | "mac" | "ios" | "android" | "linux">("windows");
  const [isGoogleSheetsModalOpen, setIsGoogleSheetsModalOpen] = useState(false);

  // File to base64 reader helper
  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64String = reader.result as string;
        const cleaned = base64String.split(",")[1];
        resolve(cleaned);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  // Add real uploaded PDF files to the queue
  const handleAddFiles = (files: File[]) => {
    const newItems: QueueItem[] = files.map((file) => ({
      id: Math.random().toString(36).substring(2, 9),
      fileName: file.name,
      fileSize: file.size,
      status: "idle",
      progress: 0,
    }));

    // Save actual file references for processing
    const updatedNewItems = newItems.map((item, index) => {
      // Temporarily store the File object so we can read it later
      return {
        ...item,
        _rawFile: files[index]
      } as QueueItem & { _rawFile?: File };
    });

    setQueue((prev) => [...prev, ...updatedNewItems]);
  };

  // Inject pre-loaded mock templates instantly for zero-config testing
  const handleInjectMock = (templateName: string) => {
    const template = SAMPLE_TEMPLATES.find((t) => t.name === templateName);
    if (!template) return;

    const mockItem: QueueItem = {
      id: `mock-${Math.random().toString(36).substring(2, 9)}`,
      fileName: `${template.name.toLowerCase().replace(/\s+/g, "_")}_invoice_with_crop_marks.pdf`,
      fileSize: 184320, // 180 KB approx
      status: "completed",
      progress: 100,
      isMock: true,
      extractedData: { ...template.data },
    };

    setQueue((prev) => [mockItem, ...prev]);
  };

  const handleClearQueue = () => {
    setQueue([]);
    setApiConfigError(null);
  };

  const handleDeleteItem = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleReviewItem = (item: QueueItem) => {
    setSelectedItem(item);
  };

  // Save reviewed/modified invoice details
  const handleSaveVerifiedData = (id: string, updatedData: ExtractedInvoice) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, extractedData: updatedData } : item
      )
    );
    setSelectedItem(null);
  };

  // Process a single file in the queue using the backend /api/analyze-pdf endpoint
  const processQueueItem = async (item: QueueItem & { _rawFile?: File }) => {
    // 1. Update status to uploading
    setQueue((prev) =>
      prev.map((q) => (q.id === item.id ? { ...q, status: "uploading", progress: 20 } : q))
    );

    try {
      if (!item._rawFile) {
        throw new Error("Source PDF file reference is missing.");
      }

      // Convert file to Base64
      const base64Data = await fileToBase64(item._rawFile);

      // 2. Update status to analyzing
      setQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: "analyzing", progress: 50 } : q))
      );

      // Call Express backend to analyze PDF
      const response = await fetch("/api/analyze-pdf", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fileBase64: base64Data,
          fileName: item.fileName,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        if (result.isConfigError) {
          setApiConfigError(result.error);
        }
        throw new Error(result.error || "Failed to analyze PDF file.");
      }

      // 3. Success! Set to completed with extracted invoice details
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? {
                ...q,
                status: "completed",
                progress: 100,
                extractedData: result.data,
              }
            : q
        )
      );
    } catch (err: any) {
      console.error(`Error processing ${item.fileName}:`, err);
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? {
                ...q,
                status: "failed",
                progress: 100,
                error: err.message || "An unknown error occurred during PDF analysis.",
              }
            : q
        )
      );
    }
  };

  // Process all pending "idle" items in the queue
  const handleProcessAll = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    setApiConfigError(null);

    const pending = queue.filter((item) => item.status === "idle");

    // Process them sequentially to avoid overloading the model or rate limits
    for (const item of pending) {
      await processQueueItem(item);
    }

    setIsProcessing(false);
  };

  // Retry a failed queue item
  const handleRetryItem = async (id: string) => {
    const item = queue.find((q) => q.id === id);
    if (item) {
      await processQueueItem(item);
    }
  };

  // Process a single queue item manually
  const handleProcessItem = async (id: string) => {
    const item = queue.find((q) => q.id === id);
    if (item) {
      await processQueueItem(item);
    }
  };

  // Trigger bulk download of fully processed invoices into Excel
  const handleExportSpreadsheet = () => {
    const completed = queue.filter(
      (item) => item.status === "completed" && item.extractedData
    ) as { fileName: string; extractedData: ExtractedInvoice }[];

    if (completed.length === 0) return;

    const exportList = completed.map((item) => ({
      fileName: item.fileName,
      data: item.extractedData!,
    }));

    exportInvoicesToExcel(exportList, "Extracted_Bulk_Invoices_Report.xlsx");
  };

  // Metrics calculations
  const totalCompleted = queue.filter((item) => item.status === "completed").length;
  const totalInQueue = queue.length;

  const totalValueSum = queue.reduce((sum, item) => {
    if (item.status === "completed" && item.extractedData) {
      // Normalizing to approximate numeric scale for different currencies
      let multiplier = 1;
      if (item.extractedData.currency === "GBP") multiplier = 1.3;
      if (item.extractedData.currency === "EUR") multiplier = 1.1;
      if (item.extractedData.currency === "INR") multiplier = 0.012; // Approx USD rate
      return sum + (item.extractedData.totalAmount * multiplier);
    }
    return sum;
  }, 0);

  const marksDetectedCount = queue.filter((item) => {
    if (item.status === "completed" && item.extractedData) {
      const marks = item.extractedData.marksAndCuts.toLowerCase();
      return /crop|trim|cut|punch|hole|stamp|signature|watermark|staple/i.test(marks);
    }
    return false;
  }).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans flex flex-col antialiased">
      {/* Upper Navigation Bar */}
      <header className="bg-white border-b border-slate-200 py-4 px-6 sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-slate-900 text-white rounded-xl shadow-md">
              <FileSpreadsheet className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-md font-bold text-slate-900 tracking-tight">
                PDF Visual Mark & Data Extractor
              </h1>
              <p className="text-[10px] font-medium text-slate-400 font-mono flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 text-emerald-500" /> Server-side Gemini 3.5 Flash Model Connected
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsGoogleSheetsModalOpen(true)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-xl transition-all flex items-center gap-2 shadow-xs"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              <span>Link Google Sheet</span>
            </button>

            {totalCompleted > 0 && (
              <button
                onClick={handleExportSpreadsheet}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition-all flex items-center gap-2"
              >
                <Download className="h-3.5 w-3.5" />
                Export {totalCompleted} to Excel
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-6">
        
        {/* API Key Missing Notification banner */}
        {apiConfigError && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl text-xs flex gap-3 shadow-xs">
            <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block mb-1">Gemini API Key Missing or Incorrect</span>
              <p className="leading-relaxed text-amber-700">
                The extraction service returned: <code className="bg-amber-100 px-1 py-0.5 rounded font-mono font-semibold">{apiConfigError}</code>. 
                <br />
                To process your own uploaded PDFs, please configure your <strong className="font-bold">GEMINI_API_KEY</strong> securely within the <strong className="font-bold">Settings &rarr; Secrets</strong> panel in the top menu of Google AI Studio.
                <br />
                <span className="font-medium mt-1.5 block text-slate-700">
                  💡 In the meantime, you can test the entire workflow instantly by clicking any of the <strong>preloaded samples</strong> below!
                </span>
              </p>
            </div>
          </div>
        )}

        {/* Dashboard Stat Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center gap-4">
            <div className="p-3 bg-slate-50 border border-slate-150 rounded-xl text-slate-600">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Ingested Invoices</span>
              <span className="text-xl font-extrabold text-slate-800">{totalInQueue}</span>
              <span className="text-[10px] text-slate-400 block mt-0.5">{queue.filter(q => q.status === 'idle').length} pending analysis</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center gap-4">
            <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-600">
              <CheckCircle className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Fully Extracted</span>
              <span className="text-xl font-extrabold text-slate-800">{totalCompleted}</span>
              <span className="text-[10px] text-emerald-500 block font-medium mt-0.5">Ready for Excel report</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center gap-4">
            <div className="p-3 bg-amber-50 border border-amber-100 rounded-xl text-amber-600">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Visual Marks Audited</span>
              <span className="text-xl font-extrabold text-slate-800">{marksDetectedCount}</span>
              <span className="text-[10px] text-slate-400 block mt-0.5">Cuts, trimlines & stamps</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-center gap-4">
            <div className="p-3 bg-slate-900 text-white rounded-xl">
              <TrendingUp className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Extracted Value (~USD)</span>
              <span className="text-xl font-extrabold text-slate-800">
                ${totalValueSum.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">Aggregated value</span>
            </div>
          </div>
        </div>

        {/* Bulk Ingestion panel */}
        <BulkUploader
          queue={queue}
          onAddFiles={handleAddFiles}
          onInjectMock={handleInjectMock}
          onClearQueue={handleClearQueue}
          onProcessAll={handleProcessAll}
          onRetryItem={handleRetryItem}
          onProcessItem={handleProcessItem}
        />

        {/* Invoices data Table */}
        <InvoiceTable
          queue={queue}
          onReviewItem={handleReviewItem}
          onDeleteItem={handleDeleteItem}
          onOpenGoogleSheetsModal={() => setIsGoogleSheetsModalOpen(true)}
        />

        {/* Cross-Platform Standalone Installer Guide */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 text-white rounded-2xl p-6 shadow-xl border border-slate-700/80 mt-8" id="pwa-install-panel">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2.5 py-0.5 rounded inline-block">
                Universal Installer
              </span>
              <h3 className="text-base font-bold text-white mt-1.5 flex items-center gap-2">
                <Laptop className="h-4 w-4 text-emerald-400" /> Install Standalone App (Windows, macOS, iOS, Android, Linux)
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-normal">
                This web application is standard-compliant and optimized for all form factors. Follow these native browser shortcuts to run this app offline in a standalone window, directly pinned to your home screen or desktop!
              </p>
            </div>
            
            <div className="text-left md:text-right text-[10px] font-mono text-emerald-400 font-bold bg-slate-950/60 p-2.5 rounded-lg border border-slate-800 flex items-center gap-2 self-start md:self-center">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping"></span>
              PWA COMPLIANCE ACTIVE
            </div>
          </div>

          {/* Interactive Platform Tabs */}
          <div className="flex flex-wrap gap-2 mt-5 border-b border-slate-800 pb-4">
            <button
              type="button"
              onClick={() => setInstallerTab("windows")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
                installerTab === "windows"
                  ? "bg-slate-700 text-white border border-slate-600"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Monitor className="h-3.5 w-3.5 text-blue-400" />
              <span>Windows Laptop / PC</span>
            </button>

            <button
              type="button"
              onClick={() => setInstallerTab("mac")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
                installerTab === "mac"
                  ? "bg-slate-700 text-white border border-slate-600"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Apple className="h-3.5 w-3.5 text-slate-300" />
              <span>macOS MacBook</span>
            </button>

            <button
              type="button"
              onClick={() => setInstallerTab("android")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
                installerTab === "android"
                  ? "bg-slate-700 text-white border border-slate-600"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
              <span>Android Phones</span>
            </button>

            <button
              type="button"
              onClick={() => setInstallerTab("ios")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
                installerTab === "ios"
                  ? "bg-slate-700 text-white border border-slate-600"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5 text-indigo-400" />
              <span>Apple iOS (iPhone/iPad)</span>
            </button>

            <button
              type="button"
              onClick={() => setInstallerTab("linux")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
                installerTab === "linux"
                  ? "bg-slate-700 text-white border border-slate-600"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Globe className="h-3.5 w-3.5 text-amber-400" />
              <span>Linux & Chromebooks</span>
            </button>
          </div>

          {/* Dynamic Instructions Grid */}
          <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-4">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                How to save & run standalone on your device:
              </h4>

              {installerTab === "windows" && (
                <ul className="space-y-2.5 text-xs text-slate-300">
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 1</span>
                    <span>Open this application in your browser (Chrome or Microsoft Edge are recommended).</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 2</span>
                    <span>Look at the right side of your address bar for the <strong>"Install App" icon</strong> (resembles an overlapping monitor or a plus circle icon).</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 3</span>
                    <span>Click <strong>"Install"</strong>. The app will launch in an elegant standalone window without a browser frame, and will pin a launcher shortcut to your desktop & taskbar!</span>
                  </li>
                </ul>
              )}

              {installerTab === "mac" && (
                <ul className="space-y-2.5 text-xs text-slate-300">
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 1</span>
                    <span>Open this application in <strong>Google Chrome</strong> or <strong>Safari</strong> on your Mac.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 2</span>
                    <span><strong>In Chrome:</strong> Click the overlapping screen icon in the address bar to install. <br /><strong>In Safari:</strong> Go to the menu bar &rarr; click <strong>File</strong> &rarr; select <strong>"Add to Dock..."</strong></span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 3</span>
                    <span>Confirm the name "Visual Mark Extractor" and click <strong>Add</strong>. It is now saved as a standalone macOS App in your Dock & Launchpad!</span>
                  </li>
                </ul>
              )}

              {installerTab === "android" && (
                <ul className="space-y-2.5 text-xs text-slate-300">
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 1</span>
                    <span>Launch Google Chrome on your Android mobile device and visit this App URL.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 2</span>
                    <span>Tap the <strong>three-dots menu (&bull;&bull;&bull;)</strong> in the top-right corner of Chrome.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 3</span>
                    <span>Select <strong>"Add to Home screen"</strong> or <strong>"Install App"</strong>. The app will be saved with its custom icon on your device launcher!</span>
                  </li>
                </ul>
              )}

              {installerTab === "ios" && (
                <ul className="space-y-2.5 text-xs text-slate-300">
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 1</span>
                    <span>Open the default <strong>Safari browser</strong> on your iPhone or iPad and navigate to this app.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 2</span>
                    <span>Tap the <strong>Share</strong> icon (the square icon with an arrow pointing upwards) in the bottom toolbar.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 3</span>
                    <span>Scroll down and select <strong>"Add to Home Screen"</strong>. Tap <strong>Add</strong> in the top-right. It will run in full-screen mode like a native iOS App!</span>
                  </li>
                </ul>
              )}

              {installerTab === "linux" && (
                <ul className="space-y-2.5 text-xs text-slate-300">
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 1</span>
                    <span>Open any Chromium-based browser on Linux or your Chromebook.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 2</span>
                    <span>Click the <strong>Install App icon</strong> in the right-hand corner of the URL bar.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="bg-slate-800 text-slate-300 font-bold px-1.5 py-0.2 rounded text-[10px] mt-0.5 font-mono">STEP 3</span>
                    <span>Confirm installation. You can now launch this desktop app directly from your Linux applications drawer or desktop dock!</span>
                  </li>
                </ul>
              )}
            </div>

            {/* Offline Capability Checkbox Callout */}
            <div className="lg:col-span-4 bg-slate-950/40 p-4 border border-slate-800 rounded-xl space-y-3.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Benefits of Standalone App Mode:</span>
              <div className="space-y-2 text-[11px] text-slate-300">
                <p className="flex items-start gap-2">
                  <span className="text-emerald-400 font-bold">&bull;</span>
                  <span><strong>Zero Browser Clutter</strong>: Hides URL bar and navigation buttons for 30% more workspace screen height.</span>
                </p>
                <p className="flex items-start gap-2">
                  <span className="text-emerald-400 font-bold">&bull;</span>
                  <span><strong>Cross-Device Continuity</strong>: Syncs state locally and supports responsive scaling on any tablet, phone, or laptop.</span>
                </p>
                <p className="flex items-start gap-2">
                  <span className="text-emerald-400 font-bold">&bull;</span>
                  <span><strong>Hardware Integration</strong>: Supports native file-handling, camera uploads, and copy-pasting shortcuts seamlessly.</span>
                </p>
              </div>
            </div>
          </div>
        </div>

      </main>

      {/* Review and Edit Modal Drawer */}
      <AnimatePresence>
        {selectedItem && (
          <InvoiceDetailModal
            item={selectedItem}
            onClose={() => setSelectedItem(null)}
            onSave={handleSaveVerifiedData}
          />
        )}
      </AnimatePresence>

      {/* Google Sheets Sync Modal */}
      <AnimatePresence>
        {isGoogleSheetsModalOpen && (
          <GoogleSheetSyncModal
            isOpen={isGoogleSheetsModalOpen}
            onClose={() => setIsGoogleSheetsModalOpen(false)}
            queue={queue}
          />
        )}
      </AnimatePresence>

      {/* Humble Footer */}
      <footer className="border-t border-slate-200 bg-white py-6 mt-12 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© 2026 PDF Visual Mark & Data Extractor. All analysis is compiled locally and processed securely server-side.</p>
          <p className="flex items-center gap-1">
            Powered by <strong className="font-semibold text-slate-600">Gemini 3.5 Flash</strong> & <strong className="font-semibold text-slate-600">SheetJS</strong>
          </p>
        </div>
      </footer>
    </div>
  );
}
