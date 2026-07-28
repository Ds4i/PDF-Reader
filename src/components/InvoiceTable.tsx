import React, { useState } from "react";
import { Search, Eye, Trash2, Calendar, Building, CheckCircle2, Circle, Scissors, FileWarning, AlertTriangle, FileSpreadsheet, HelpCircle } from "lucide-react";
import { QueueItem } from "../types";

interface InvoiceTableProps {
  queue: QueueItem[];
  onReviewItem: (item: QueueItem) => void;
  onDeleteItem: (id: string) => void;
  onOpenGoogleSheetsModal?: () => void;
}

export default function InvoiceTable({
  queue,
  onReviewItem,
  onDeleteItem,
  onOpenGoogleSheetsModal,
}: InvoiceTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  // Tab Partitions: 'all' | 'complete' | 'ssp' | 'blur' | 'circles' | 'cuts' | 'shortExcess'
  const [activePartition, setActivePartition] = useState<string>("all");

  const completedInvoices = queue.filter(
    (item) => item.status === "completed" && item.extractedData
  );

  // Derive Audit Status for each invoice
  const getAuditStatus = (item: QueueItem): "Complete Receiving" | "SSP" | "Image is Blur" => {
    const data = item.extractedData;
    if (!data) return "Image is Blur";
    if (data.aiAuditStatus) return data.aiAuditStatus;
    if (data.isImageBlur) return "Image is Blur";
    if (data.hasCircleOnArticle || data.hasCutOnArticle || data.hasShortOrExcessWritten || data.hasDiscrepancy) {
      return "SSP";
    }
    return "Complete Receiving";
  };

  // Counts for tabs
  const countComplete = completedInvoices.filter(i => getAuditStatus(i) === "Complete Receiving").length;
  const countSSP = completedInvoices.filter(i => getAuditStatus(i) === "SSP").length;
  const countBlur = completedInvoices.filter(i => getAuditStatus(i) === "Image is Blur").length;

  const countCircles = completedInvoices.filter(item => item.extractedData?.hasCircleOnArticle).length;
  const countCuts = completedInvoices.filter(item => item.extractedData?.hasCutOnArticle).length;
  const countShortExcess = completedInvoices.filter(item => item.extractedData?.hasShortOrExcessWritten).length;

  const filteredInvoices = completedInvoices.filter((item) => {
    const data = item.extractedData!;
    const status = getAuditStatus(item);
    const searchString = `${item.fileName} ${data.vendorName} ${data.invoiceNumber} ${data.marksAndCuts} ${data.shortOrExcessDetails || ""} ${status}`.toLowerCase();
    const matchesSearch = searchString.includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;

    if (activePartition === "complete") return status === "Complete Receiving";
    if (activePartition === "ssp") return status === "SSP";
    if (activePartition === "blur") return status === "Image is Blur";
    if (activePartition === "circles") return !!data.hasCircleOnArticle;
    if (activePartition === "cuts") return !!data.hasCutOnArticle;
    if (activePartition === "shortExcess") return !!data.hasShortOrExcessWritten;

    return true;
  });

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden" id="invoice-records-section">
      {/* Header Info */}
      <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-800 flex items-center gap-2">
            AI Partitioned Audits & Extraction Records
            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-mono font-bold">
              3-State Audit Active
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Automated status classification: Complete Receiving (clean), SSP (discrepancy detected), Image is Blur (unreadable).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Google Sheets Link Button */}
          {onOpenGoogleSheetsModal && (
            <button
              onClick={onOpenGoogleSheetsModal}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg transition-all flex items-center gap-1.5 shadow-xs"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Link Google Sheet
            </button>
          )}

          {/* Global Search */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search vendor, ID, status..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400 bg-white w-full sm:w-[200px]"
            />
          </div>
        </div>
      </div>

      {/* Visual Partition Segmented Controls */}
      <div className="bg-slate-50/40 border-b border-slate-200 px-4 py-2 flex flex-wrap gap-2 items-center">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">
          Audit Status:
        </span>
        
        <button
          onClick={() => setActivePartition("all")}
          className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
            activePartition === "all"
              ? "bg-slate-800 text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <span>All</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activePartition === "all" ? "bg-slate-700 text-slate-100" : "bg-slate-200 text-slate-600"}`}>
            {completedInvoices.length}
          </span>
        </button>

        <button
          onClick={() => setActivePartition("complete")}
          className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
            activePartition === "complete"
              ? "bg-emerald-600 text-white shadow-xs"
              : "text-slate-600 hover:text-emerald-700 hover:bg-emerald-50"
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
          <span>Complete Receiving</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activePartition === "complete" ? "bg-emerald-800 text-emerald-100" : "bg-emerald-100 text-emerald-800"}`}>
            {countComplete}
          </span>
        </button>

        <button
          onClick={() => setActivePartition("ssp")}
          className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
            activePartition === "ssp"
              ? "bg-red-600 text-white shadow-xs"
              : "text-slate-600 hover:text-red-700 hover:bg-red-50"
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5 text-red-300" />
          <span>SSP (Discrepancy)</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activePartition === "ssp" ? "bg-red-800 text-red-100" : "bg-red-100 text-red-800"}`}>
            {countSSP}
          </span>
        </button>

        <button
          onClick={() => setActivePartition("blur")}
          className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 ${
            activePartition === "blur"
              ? "bg-amber-600 text-white shadow-xs"
              : "text-slate-600 hover:text-amber-700 hover:bg-amber-50"
          }`}
        >
          <HelpCircle className="h-3.5 w-3.5 text-amber-300" />
          <span>Image is Blur</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activePartition === "blur" ? "bg-amber-800 text-amber-100" : "bg-amber-100 text-amber-800"}`}>
            {countBlur}
          </span>
        </button>

        <div className="h-4 w-[1px] bg-slate-300 mx-1 hidden sm:block" />

        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1 hidden sm:inline">
          Markings:
        </span>

        <button
          onClick={() => setActivePartition("circles")}
          className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 ${
            activePartition === "circles"
              ? "bg-blue-600 text-white"
              : "text-slate-600 hover:text-blue-600 hover:bg-blue-50"
          }`}
        >
          <Circle className="h-3 w-3 text-blue-400 fill-blue-400/20" />
          <span>Circles ({countCircles})</span>
        </button>

        <button
          onClick={() => setActivePartition("cuts")}
          className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 ${
            activePartition === "cuts"
              ? "bg-rose-600 text-white"
              : "text-slate-600 hover:text-rose-600 hover:bg-rose-50"
          }`}
        >
          <Scissors className="h-3 w-3 text-rose-400" />
          <span>Cuts ({countCuts})</span>
        </button>

        <button
          onClick={() => setActivePartition("shortExcess")}
          className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 ${
            activePartition === "shortExcess"
              ? "bg-amber-600 text-white"
              : "text-slate-600 hover:text-amber-600 hover:bg-amber-50"
          }`}
        >
          <FileWarning className="h-3 w-3 text-amber-400" />
          <span>Short/Excess ({countShortExcess})</span>
        </button>
      </div>

      {/* Table & No matches state */}
      {filteredInvoices.length === 0 ? (
        <div className="p-12 text-center text-slate-400">
          <div className="mb-3 flex justify-center">
            <div className="p-4 bg-slate-50 border border-slate-100 rounded-full text-slate-300">
              <Search className="h-8 w-8" />
            </div>
          </div>
          <p className="text-sm font-medium text-slate-600">No invoices match this filter</p>
          <p className="text-xs text-slate-400 mt-1">
            {completedInvoices.length === 0
              ? "Upload invoices or trigger any preloaded test sample above to see immediate results."
              : `Adjust your search keywords or click another partition tab above.`}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-150 text-[11px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/40">
                <th className="py-3 px-5">Source Vendor & File</th>
                <th className="py-3 px-4">Invoice Identifier</th>
                <th className="py-3 px-4">AI Sheet Audit Status</th>
                <th className="py-3 px-4">Detected Partition Marks</th>
                <th className="py-3 px-4 text-right">Invoice Amount</th>
                <th className="py-3 px-5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredInvoices.map((item) => {
                const data = item.extractedData!;
                const auditStatus = getAuditStatus(item);
                const isSSP = auditStatus === "SSP";
                const isBlur = auditStatus === "Image is Blur";

                return (
                  <tr key={item.id} className="hover:bg-slate-50/55 transition-colors">
                    {/* Source Vendor & File */}
                    <td className="py-4 px-5">
                      <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <Building className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                        {data.vendorName}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate max-w-[220px] mt-0.5" title={data.vendorDetails}>
                        {data.vendorDetails}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-1">
                        <span className="text-slate-300">File:</span> {item.fileName}
                      </div>
                    </td>

                    {/* Identifiers - Red background if SSP (matching user's Google Sheet screenshot) */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className={`font-mono text-xs font-bold px-2.5 py-1 rounded-md inline-block border ${
                        isSSP 
                          ? "bg-red-600 text-white border-red-700 shadow-xs" 
                          : "text-slate-700 bg-slate-100 border-slate-200"
                      }`}>
                        {data.invoiceNumber || "N/A"}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1.5 flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-slate-300" />
                        {data.invoiceDate || "N/A"}
                      </div>
                    </td>

                    {/* AI Sheet Audit Status Column */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      {auditStatus === "Complete Receiving" && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          Complete Receiving
                        </div>
                      )}
                      {auditStatus === "SSP" && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 text-xs font-bold">
                          <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                          SSP
                        </div>
                      )}
                      {auditStatus === "Image is Blur" && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold">
                          <HelpCircle className="h-3.5 w-3.5 text-amber-600" />
                          Image is Blur
                        </div>
                      )}
                    </td>

                    {/* Detected Partition Marks */}
                    <td className="py-4 px-4">
                      <div className="max-w-[300px] space-y-1.5">
                        {/* Highlights based on Partition flags */}
                        <div className="flex flex-wrap gap-1">
                          {data.hasCircleOnArticle && (
                            <span className="text-[9px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100 flex items-center gap-1">
                              <Circle className="h-2.5 w-2.5 text-blue-500 fill-blue-500/20" />
                              Circles on Article
                            </span>
                          )}

                          {data.hasCutOnArticle && (
                            <span className="text-[9px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-100 flex items-center gap-1">
                              <Scissors className="h-2.5 w-2.5 text-rose-500" />
                              Cut on Article
                            </span>
                          )}

                          {data.hasShortOrExcessWritten && (
                            <span className="text-[9px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-100 flex items-center gap-1">
                              <AlertTriangle className="h-2.5 w-2.5 text-amber-500" />
                              Short / Excess
                            </span>
                          )}
                        </div>

                        {/* Description Box */}
                        <p className="text-[10px] text-slate-500 line-clamp-2 leading-relaxed bg-slate-50 border border-slate-100 rounded-lg p-2 font-medium">
                          {data.marksAndCuts}
                        </p>
                      </div>
                    </td>

                    {/* Total Amount */}
                    <td className="py-4 px-4 text-right whitespace-nowrap">
                      <div className="font-bold text-slate-800 text-sm">
                        {data.currency || "$"} {data.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                      {data.taxAmount > 0 && (
                        <div className="text-[10px] text-slate-400 mt-1">
                          Tax: {data.currency || "$"} {data.taxAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </div>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-4 px-5 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => onReviewItem(item)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors inline-flex items-center gap-1 text-xs font-semibold"
                          title="Inspect Invoice"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </button>
                        <button
                          onClick={() => onDeleteItem(item.id)}
                          className="p-1.5 text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-100 rounded-lg transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
