import React, { useState, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Upload, FileText, CheckCircle, AlertCircle, RefreshCw, Layers, Sparkles } from "lucide-react";
import { QueueItem, SAMPLE_TEMPLATES } from "../types";

interface BulkUploaderProps {
  queue: QueueItem[];
  onAddFiles: (files: File[]) => void;
  onInjectMock: (templateName: string) => void;
  onClearQueue: () => void;
  onProcessAll: () => void;
  onRetryItem?: (id: string) => void;
  onProcessItem?: (id: string) => void;
}

export default function BulkUploader({
  queue,
  onAddFiles,
  onInjectMock,
  onClearQueue,
  onProcessAll,
  onRetryItem,
  onProcessItem,
}: BulkUploaderProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const filesArray = Array.from(e.dataTransfer.files) as File[];
      const pdfFiles = filesArray.filter((file) => file.type === "application/pdf" || file.name.endsWith(".pdf"));
      if (pdfFiles.length > 0) {
        onAddFiles(pdfFiles);
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const filesArray = Array.from(e.target.files) as File[];
      const pdfFiles = filesArray.filter((file) => file.type === "application/pdf" || file.name.endsWith(".pdf"));
      if (pdfFiles.length > 0) {
        onAddFiles(pdfFiles);
      }
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const pendingCount = queue.filter((item) => item.status === "idle").length;
  const processingCount = queue.filter((item) => item.status === "uploading" || item.status === "analyzing").length;
  const completedCount = queue.filter((item) => item.status === "completed").length;
  const failedCount = queue.filter((item) => item.status === "failed").length;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Layers className="h-5 w-5 text-slate-600" />
            Bulk Document Ingestion
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Drag and drop your PDF invoices. Files are processed <strong className="text-slate-700 font-semibold">one-by-one sequentially</strong> to ensure optimal rate-limit handling and avoid network bottlenecks.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {queue.length > 0 && (
            <button
              onClick={onClearQueue}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            >
              Clear Queue
            </button>
          )}
          {pendingCount > 0 && (
            <button
              onClick={onProcessAll}
              disabled={processingCount > 0}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 disabled:bg-slate-300 rounded-lg shadow-sm transition-all flex items-center gap-1.5"
              title="Processes all pending items sequentially one-by-one"
            >
              <RefreshCw className={`h-3 w-3 ${processingCount > 0 ? "animate-spin" : ""}`} />
              Extract All ({pendingCount} Sequential)
            </button>
          )}
        </div>
      </div>

      {/* Drag & Drop Area */}
      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={triggerFileInput}
        className={`relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
          isDragActive
            ? "border-slate-800 bg-slate-50 scale-[0.99]"
            : "border-slate-200 hover:border-slate-400 bg-slate-50/50 hover:bg-slate-50"
        }`}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="application/pdf"
          multiple
          className="hidden"
        />

        <div className="flex flex-col items-center justify-center">
          <div className="p-3 bg-white border border-slate-200 rounded-full shadow-sm mb-4">
            <Upload className="h-6 w-6 text-slate-600" />
          </div>
          <p className="text-sm font-medium text-slate-700">
            Drag & drop bulk PDFs here, or <span className="text-slate-900 underline underline-offset-2">browse files</span>
          </p>
          <p className="text-xs text-slate-400 mt-1">Supports multi-page PDFs up to 50MB</p>
        </div>
      </div>

      {/* Preloaded Sample Injections */}
      <div className="mt-5 border-t border-slate-100 pt-5">
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="h-4 w-4 text-slate-500 animate-pulse" />
          <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
            No PDFs handy? Test instantly with pre-loaded invoice templates:
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {SAMPLE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.name}
              onClick={() => onInjectMock(tpl.name)}
              className="text-left p-3 border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/60 rounded-xl transition-all shadow-sm flex flex-col justify-between group"
            >
              <div>
                <div className="text-xs font-bold text-slate-800 group-hover:text-slate-900 flex items-center justify-between">
                  {tpl.name}
                  <span className="text-[10px] font-normal text-slate-400 border border-slate-100 px-1.5 py-0.5 rounded-full bg-slate-50">
                    {tpl.data.currency} {tpl.data.totalAmount.toLocaleString()}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1 leading-normal line-clamp-2">
                  {tpl.description}
                </p>
              </div>
              <div className="text-[10px] font-medium text-slate-600 mt-2 flex items-center gap-1">
                Inject Mock Analysis →
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Queue Listing */}
      {queue.length > 0 && (
        <div className="mt-6 border-t border-slate-100 pt-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
              Processing Queue ({queue.length})
            </h3>
            <div className="flex gap-3 text-xs text-slate-500 font-medium">
              <span className="text-slate-500">{completedCount} Ready</span>
              {failedCount > 0 && <span className="text-red-500">{failedCount} Failed</span>}
              {processingCount > 0 && <span className="text-slate-600 animate-pulse">{processingCount} Processing</span>}
            </div>
          </div>

          <div className="space-y-2 max-h-[220px] overflow-y-auto pr-2">
            <AnimatePresence initial={false}>
              {queue.map((item) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-3 border border-slate-100 rounded-xl bg-slate-50/50 hover:bg-slate-50 gap-2"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="p-2 bg-white border border-slate-150 rounded-lg text-slate-500 mt-0.5">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-medium text-slate-800 truncate block max-w-xs md:max-w-md">
                          {item.fileName}
                        </span>
                        {item.isMock && (
                          <span className="text-[9px] bg-slate-100 border border-slate-200 px-1 py-0.2 rounded font-mono text-slate-500">
                            Preloaded Mock
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] text-slate-400 font-mono">
                          {(item.fileSize / 1024).toFixed(1)} KB
                        </span>
                      </div>
                      {item.status === "failed" && item.error && (
                        <div className="text-[10px] text-red-600 font-medium leading-relaxed mt-1 p-2 bg-red-50/50 border border-red-100 rounded-lg">
                          <strong>Extraction Error:</strong> {item.error.includes("Failed to fetch") 
                            ? "Network timeout or file too large. The Gemini API took too long to analyze this high-resolution scanned document, or your network connection was interrupted. Please retry." 
                            : item.error}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    {/* Status badge */}
                    {item.status === "idle" && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-medium text-slate-400 bg-slate-100/60 px-2 py-0.5 rounded-full border border-slate-200">
                          Queued
                        </span>
                        {onProcessItem && (
                          <button
                            type="button"
                            onClick={() => onProcessItem(item.id)}
                            className="px-2 py-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-100 hover:border-emerald-200 rounded-md transition-all flex items-center gap-1"
                            title="Extract this document"
                          >
                            <RefreshCw className="h-2.5 w-2.5 text-emerald-500" />
                            <span>Extract</span>
                          </button>
                        )}
                      </div>
                    )}
                    {item.status === "uploading" && (
                      <span className="text-[10px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200 animate-pulse flex items-center gap-1">
                        <RefreshCw className="h-2.5 w-2.5 animate-spin" />
                        Uploading
                      </span>
                    )}
                    {item.status === "analyzing" && (
                      <span className="text-[10px] font-medium text-slate-700 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200 animate-pulse flex items-center gap-1">
                        <RefreshCw className="h-2.5 w-2.5 animate-spin" />
                        AI Extraction
                      </span>
                    )}
                    {item.status === "completed" && (
                      <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 flex items-center gap-1">
                        <CheckCircle className="h-2.5 w-2.5 text-emerald-500" />
                        Ready
                      </span>
                    )}
                    {item.status === "failed" && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-medium text-red-700 bg-red-50 px-2 py-0.5 rounded-full border border-red-100 flex items-center gap-1" title={item.error}>
                          <AlertCircle className="h-2.5 w-2.5 text-red-500" />
                          Failed
                        </span>
                        {onRetryItem && (
                          <button
                            type="button"
                            onClick={() => onRetryItem(item.id)}
                            className="px-2 py-0.5 text-[10px] font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md transition-colors flex items-center gap-1"
                            title="Retry analysis"
                          >
                            <RefreshCw className="h-2.5 w-2.5 text-slate-500" />
                            <span>Retry</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}
    </div>
  );
}
