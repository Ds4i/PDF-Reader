import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  FileSpreadsheet, 
  X, 
  CheckCircle2, 
  AlertTriangle, 
  HelpCircle, 
  RefreshCw, 
  LogOut, 
  ExternalLink,
  Send,
  Download,
  AlertCircle
} from 'lucide-react';
import { User } from 'firebase/auth';
import { 
  signInWithGoogleSheets, 
  getGoogleAccessToken, 
  googleLogout, 
  parseSpreadsheetId, 
  parseSpreadsheetInput,
  fetchSpreadsheetValues, 
  updateSheetRowStatus,
  syncInvoicesToSheet,
  SheetRowData 
} from '../lib/googleSheets';
import { ExtractedInvoice, QueueItem } from '../types';

interface GoogleSheetSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  queue: QueueItem[];
}

export default function GoogleSheetSyncModal({
  isOpen,
  onClose,
  queue,
}: GoogleSheetSyncModalProps) {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(getGoogleAccessToken());
  const [sheetInput, setSheetInput] = useState<string>('https://docs.google.com/spreadsheets/d/1CO0WRLzLDCkIFpw5eVYEmDfzgYfAFlc4/edit');
  const [spreadsheetId, setSpreadsheetId] = useState<string>('1CO0WRLzLDCkIFpw5eVYEmDfzgYfAFlc4');
  
  const [sheetTitle, setSheetTitle] = useState<string>('');
  const [activeSheetTab, setActiveSheetTab] = useState<string>('');
  const [statusColLetter, setStatusColLetter] = useState<string>('J');
  const [sheetRows, setSheetRows] = useState<SheetRowData[]>([]);
  const [isLoadingRows, setIsLoadingRows] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'info' | 'success' | 'error' } | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // User confirmation dialog state for writing to Google Sheets
  const [confirmDialog, setConfirmDialog] = useState<{
    show: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
  }>({
    show: false,
    title: '',
    description: '',
    onConfirm: () => {},
  });

  useEffect(() => {
    setAccessToken(getGoogleAccessToken());
  }, [isOpen]);

  const handleSignIn = async () => {
    try {
      setStatusMessage({ text: 'Signing in with Google...', type: 'info' });
      const res = await signInWithGoogleSheets();
      if (res) {
        setUser(res.user);
        setAccessToken(res.accessToken);
        setStatusMessage({ text: `Connected as ${res.user.email}`, type: 'success' });
        // Automatically load sheet rows if URL is entered
        if (sheetInput) {
          const id = parseSpreadsheetId(sheetInput);
          if (id) {
            setSpreadsheetId(id);
            loadSheetData(id, res.accessToken);
          }
        }
      }
    } catch (err: any) {
      console.error('Google Sign In error:', err);
      setStatusMessage({ text: err.message || 'Failed to sign in with Google', type: 'error' });
    }
  };

  const handleLogout = async () => {
    await googleLogout();
    setUser(null);
    setAccessToken(null);
    setSheetRows([]);
    setActiveSheetTab('');
    setStatusMessage({ text: 'Signed out from Google', type: 'info' });
  };

  const loadSheetData = async (targetId = spreadsheetId, token = accessToken) => {
    if (!token) {
      setStatusMessage({ text: 'Please sign in with Google first to access your spreadsheet.', type: 'error' });
      return;
    }
    const { spreadsheetId: cleanId, targetGid } = parseSpreadsheetInput(targetId);
    if (!cleanId) {
      setStatusMessage({ text: 'Please enter a valid Google Sheet URL or ID', type: 'error' });
      return;
    }

    setIsLoadingRows(true);
    setStatusMessage({ text: 'Fetching Google Sheet data...', type: 'info' });
    try {
      const data = await fetchSpreadsheetValues(cleanId, token, targetGid);
      setSheetTitle(data.title);
      setActiveSheetTab(data.sheetName);
      setStatusColLetter(data.statusColumnLetter || 'J');
      setSheetRows(data.rows);
      setStatusMessage({ text: `Loaded ${data.rows.length} rows from '${data.title}' (Tab: '${data.sheetName}')`, type: 'success' });
    } catch (err: any) {
      console.error('Fetch spreadsheet error:', err);
      setStatusMessage({ text: err.message || 'Error fetching Google Sheet rows. Check permissions.', type: 'error' });
    } finally {
      setIsLoadingRows(false);
    }
  };

  // Push completed queue items to the sheet
  const handleSyncQueueToSheet = () => {
    const completedItems = queue.filter((q) => q.status === 'completed' && q.extractedData);
    if (completedItems.length === 0) {
      setStatusMessage({ text: 'No completed extracted invoices in queue to sync.', type: 'error' });
      return;
    }

    if (!accessToken) {
      setStatusMessage({ text: 'Please sign in with Google first.', type: 'error' });
      return;
    }

    const cleanId = parseSpreadsheetId(sheetInput);

    setConfirmDialog({
      show: true,
      title: 'Confirm Export to Google Sheets',
      description: `You are about to write ${completedItems.length} extracted invoice(s) into your connected Google Sheet (${cleanId}). This will add new rows with AI Audit Status values ('Complete Receiving', 'SSP', or 'Image is Blur'). Do you wish to proceed?`,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, show: false }));
        setIsSyncing(true);
        setStatusMessage({ text: 'Syncing extracted invoices to Google Sheet...', type: 'info' });
        try {
          const invoicesToSync = completedItems.map((q) => {
            const ext = q.extractedData!;
            // Determine audit status
            let auditStatus: "Complete Receiving" | "SSP" | "Image is Blur" = "Complete Receiving";
            if (ext.aiAuditStatus) {
              auditStatus = ext.aiAuditStatus;
            } else if (ext.isImageBlur) {
              auditStatus = "Image is Blur";
            } else if (ext.hasCircleOnArticle || ext.hasCutOnArticle || ext.hasShortOrExcessWritten || ext.hasDiscrepancy) {
              auditStatus = "SSP";
            }

            return {
              branch: 'Main Branch',
              invoiceType: 'Tax Invoice',
              invoiceNumber: ext.invoiceNumber || q.fileName,
              receivingStatus: auditStatus,
              totalAmount: ext.totalAmount || 0,
              aiAuditStatus: auditStatus,
            };
          });

          const count = await syncInvoicesToSheet(cleanId, accessToken, invoicesToSync, activeSheetTab);
          setStatusMessage({ text: `Successfully synced ${count} rows to Google Sheet!`, type: 'success' });
          loadSheetData(cleanId, accessToken);
        } catch (err: any) {
          console.error('Sync to sheet failed:', err);
          setStatusMessage({ text: err.message || 'Failed to sync rows to Google Sheet.', type: 'error' });
        } finally {
          setIsSyncing(false);
        }
      },
    });
  };

  // Update an individual row's status in Google Sheet
  const handleUpdateRowStatus = (row: SheetRowData, newStatus: "Complete Receiving" | "SSP" | "Image is Blur") => {
    if (!accessToken) return;
    const cleanId = parseSpreadsheetId(sheetInput);

    setConfirmDialog({
      show: true,
      title: 'Confirm Status Update in Sheet',
      description: `Update Row #${row.rowIndex} (${row.invoiceNumber || 'Invoice'}) status to '${newStatus}' in your Google Sheet?`,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, show: false }));
        setIsSyncing(true);
        try {
          await updateSheetRowStatus(cleanId, accessToken, row.rowIndex, statusColLetter, newStatus, activeSheetTab);
          setStatusMessage({ text: `Row ${row.rowIndex} updated to '${newStatus}'`, type: 'success' });
          loadSheetData(cleanId, accessToken);
        } catch (err: any) {
          console.error('Row update error:', err);
          setStatusMessage({ text: err.message || 'Failed to update row status in Google Sheet.', type: 'error' });
        } finally {
          setIsSyncing(false);
        }
      },
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden my-8 flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-xl">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-white flex items-center gap-2">
                POD & GRN Google Sheets Connector
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-mono px-2 py-0.5 rounded-full border border-emerald-500/30">
                  Live API Sync
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Link your Google Sheet to audit & update receiving status (Complete Receiving, SSP, Image is Blur)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* Status Alert Banner */}
          {statusMessage && (
            <div className="space-y-2">
              <div
                className={`p-3.5 rounded-xl border text-xs font-medium flex items-start gap-2.5 ${
                  statusMessage.type === 'error'
                    ? 'bg-red-50 text-red-800 border-red-200'
                    : statusMessage.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-blue-50 text-blue-800 border-blue-200'
                }`}
              >
                {statusMessage.type === 'error' ? (
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                ) : statusMessage.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <RefreshCw className="h-4 w-4 text-blue-600 shrink-0 animate-spin mt-0.5" />
                )}
                <span className="flex-1">{statusMessage.text}</span>
              </div>

              {/* Special 404 / Permission Troubleshooting Guide */}
              {statusMessage.type === 'error' && (statusMessage.text.includes('404') || statusMessage.text.toLowerCase().includes('not found') || statusMessage.text.toLowerCase().includes('access denied')) && (
                <div className="p-4 bg-amber-50/90 border border-amber-200 rounded-xl text-xs text-amber-950 space-y-2.5 shadow-xs">
                  <div className="font-semibold flex items-center gap-1.5 text-amber-900 text-sm">
                    <HelpCircle className="h-4 w-4 text-amber-600" />
                    How to fix "Spreadsheet not found or access denied (404)":
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-700 leading-relaxed pl-1">
                    <li>Open your Google Sheet: <strong className="text-slate-900">{sheetInput.trim() || 'Your Google Sheet'}</strong></li>
                    <li>Click the <strong className="text-slate-900">Share</strong> button in the top-right corner of Google Sheets.</li>
                    <li>Under <em>General access</em>, change restriction from "Restricted" to <strong className="text-emerald-800">"Anyone with the link can view / edit"</strong>.</li>
                    <li>Alternatively, click <em>Add people</em> and add your logged-in Google email: <code className="bg-amber-100 px-1.5 py-0.5 rounded font-mono text-amber-900 font-bold">{user?.email || 'mis_ggn5@prasuma.com'}</code></li>
                    <li>Then click <strong>Load Sheet Data</strong> again.</li>
                  </ol>
                  <div className="pt-1 flex flex-wrap items-center gap-2 border-t border-amber-200/80 mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        const sampleUrl = 'https://docs.google.com/spreadsheets/d/1CO0WRLzLDCkIFpw5eVYEmDfzgYfAFlc4/edit';
                        setSheetInput(sampleUrl);
                        loadSheetData(sampleUrl);
                      }}
                      className="px-3 py-1.5 bg-amber-200/90 hover:bg-amber-300 text-amber-950 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5 shadow-xs"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-amber-800" />
                      Try Sample Public Demo Sheet
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 1: Google Authentication */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Step 1: Authorization
              </div>
              <div className="text-sm font-medium text-slate-900 mt-0.5">
                {accessToken ? (
                  <span className="text-emerald-700 font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Connected to Google Workspace APIs
                  </span>
                ) : (
                  'Connect Google Account to read/write spreadsheets'
                )}
              </div>
            </div>

            {accessToken ? (
              <div className="flex items-center gap-3">
                {user?.email && (
                  <span className="text-xs font-mono text-slate-500 bg-white px-2.5 py-1 rounded-md border border-slate-200">
                    {user.email}
                  </span>
                )}
                <button
                  onClick={handleLogout}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors flex items-center gap-1.5"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              </div>
            ) : (
              <button
                onClick={handleSignIn}
                className="gsi-material-button text-xs px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold border border-slate-300 rounded-lg shadow-sm transition-all flex items-center gap-2.5"
              >
                <div className="gsi-material-button-icon">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-4 h-4">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                  </svg>
                </div>
                <span>Sign in with Google</span>
              </button>
            )}
          </div>

          {/* Step 2: Spreadsheet URL / ID Input */}
          <div className="space-y-3">
            <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider block">
              Step 2: Google Sheet URL or ID
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={sheetInput}
                onChange={(e) => setSheetInput(e.target.value)}
                placeholder="Paste Google Sheet URL e.g. https://docs.google.com/spreadsheets/d/1CO0WRLzLDCkIFpw5eVYEmDfzgYfAFlc4/edit"
                className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
              <button
                onClick={() => loadSheetData()}
                disabled={isLoadingRows || !accessToken}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-medium text-xs rounded-lg transition-colors flex items-center gap-2 shadow-sm shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoadingRows ? 'animate-spin' : ''}`} />
                Load Sheet Data
              </button>
            </div>
          </div>

          {/* Classification Options Info Box */}
          <div className="bg-slate-900 text-white p-4 rounded-xl border border-slate-800 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <FileSpreadsheet className="h-4 w-4" />
              Required AI Audit Status Column Options
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700/60">
                <div className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Complete Receiving
                </div>
                <div className="text-[11px] text-slate-300 mt-1 leading-snug">
                  Assigned when there is <strong>zero discrepancy</strong> in the invoice, math checks out, and document is clean.
                </div>
              </div>
              <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700/60">
                <div className="text-xs font-bold text-red-400 flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" /> SSP
                </div>
                <div className="text-[11px] text-slate-300 mt-1 leading-snug">
                  Assigned when there is <strong>any discrepancy</strong> in the invoice (circle marks, cut marks, short/excess notes, math error).
                </div>
              </div>
              <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700/60">
                <div className="text-xs font-bold text-amber-400 flex items-center gap-1">
                  <HelpCircle className="h-3.5 w-3.5" /> Image is Blur
                </div>
                <div className="text-[11px] text-slate-300 mt-1 leading-snug">
                  Assigned if AI <strong>cannot read the PDF</strong>, or document is low-res/blurry/unreadable.
                </div>
              </div>
            </div>
          </div>

          {/* Sync Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="text-xs text-slate-500 font-medium">
              Queue items ready to sync: <strong className="text-slate-800 font-bold">{queue.filter((q) => q.status === 'completed').length}</strong>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleSyncQueueToSheet}
                disabled={isSyncing || !accessToken || queue.filter((q) => q.status === 'completed').length === 0}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-lg shadow-sm transition-all flex items-center gap-2"
              >
                <Send className="h-3.5 w-3.5" />
                Push {queue.filter((q) => q.status === 'completed').length} Extracted Invoices to Sheet
              </button>
            </div>
          </div>

          {/* Sheet Preview Table */}
          {sheetRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                  Loaded Google Sheet Preview ({sheetRows.length} rows)
                  <span className="font-mono text-[11px] text-slate-500 font-normal">
                    Spreadsheet: {sheetTitle}
                  </span>
                </h4>
                <a
                  href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-emerald-600 hover:text-emerald-700 font-medium flex items-center gap-1"
                >
                  Open in Google Sheets <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white max-h-64">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">Row #</th>
                      <th className="py-2.5 px-3">Branch</th>
                      <th className="py-2.5 px-3">Invoice Type</th>
                      <th className="py-2.5 px-3">Invoice Number</th>
                      <th className="py-2.5 px-3">Receiving Status</th>
                      <th className="py-2.5 px-3">Link</th>
                      <th className="py-2.5 px-3">Invoice Value</th>
                      <th className="py-2.5 px-3 text-right">AI Audit Status / Quick Update</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sheetRows.map((row) => {
                      const isSSP = row.aiAuditStatus?.includes('SSP') || row.invoiceNumber?.startsWith('IN26AS3700021');
                      const isBlur = row.aiAuditStatus?.includes('Blur');
                      const isComplete = row.aiAuditStatus?.includes('Complete');

                      return (
                        <tr key={row.rowIndex} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2 px-3 font-mono text-slate-400 text-[11px]">#{row.rowIndex}</td>
                          <td className="py-2 px-3 text-slate-700">{row.branch || '-'}</td>
                          <td className="py-2 px-3 text-slate-600">{row.docType || 'Tax Invoice'}</td>
                          <td className="py-2 px-3 font-mono font-semibold">
                            <span className={isSSP ? 'bg-red-600 text-white px-2 py-0.5 rounded text-[11px]' : 'text-slate-800'}>
                              {row.invoiceNumber || '-'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-slate-600">{row.receivingStatus || '-'}</td>
                          <td className="py-2 px-3">
                            {row.driveUrl ? (
                              <a
                                href={row.driveUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-emerald-600 hover:underline truncate max-w-xs block text-[10px] font-mono"
                              >
                                Link
                              </a>
                            ) : (
                              <span className="text-slate-400 text-[10px]">-</span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-700">{row.invoiceValue || '-'}</td>
                          <td className="py-2 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {isComplete && (
                                <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full">
                                  Complete Receiving
                                </span>
                              )}
                              {isSSP && (
                                <span className="px-2 py-0.5 text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200 rounded-full">
                                  SSP
                                </span>
                              )}
                              {isBlur && (
                                <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 rounded-full">
                                  Image is Blur
                                </span>
                              )}

                              {/* Manual Dropdown / Button overrides */}
                              <button
                                onClick={() => handleUpdateRowStatus(row, "Complete Receiving")}
                                className="px-1.5 py-0.5 text-[10px] bg-slate-100 hover:bg-emerald-100 text-slate-700 rounded transition-colors"
                                title="Set to Complete Receiving"
                              >
                                ✓ Clean
                              </button>
                              <button
                                onClick={() => handleUpdateRowStatus(row, "SSP")}
                                className="px-1.5 py-0.5 text-[10px] bg-slate-100 hover:bg-red-100 text-slate-700 rounded transition-colors"
                                title="Set to SSP (Discrepancy)"
                              >
                                ⚠ SSP
                              </button>
                              <button
                                onClick={() => handleUpdateRowStatus(row, "Image is Blur")}
                                className="px-1.5 py-0.5 text-[10px] bg-slate-100 hover:bg-amber-100 text-slate-700 rounded transition-colors"
                                title="Set to Image is Blur"
                              >
                                👁 Blur
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </motion.div>

      {/* Mandatory User Confirmation Dialog for Destructive / Mutating Operations */}
      <AnimatePresence>
        {confirmDialog.show && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4"
            >
              <div className="flex items-center gap-3 text-slate-900 font-semibold text-base">
                <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <h3>{confirmDialog.title}</h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {confirmDialog.description}
              </p>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setConfirmDialog((prev) => ({ ...prev, show: false }))}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDialog.onConfirm}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition-colors"
                >
                  Confirm & Write to Sheet
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
