import * as XLSX from "xlsx";
import { ExtractedInvoice } from "../types";

export function exportInvoicesToExcel(
  invoices: { fileName: string; data: ExtractedInvoice }[],
  fileName = "Extracted_Invoices_Report.xlsx"
) {
  const wb = XLSX.utils.book_new();

  // 1. Invoices Summary Sheet
  const summaryRows = invoices.map((item) => {
    const inv = item.data;
    return {
      "Source File Name": item.fileName,
      "Vendor Name": inv.vendorName,
      "Vendor Details / Address": inv.vendorDetails,
      "Invoice Number": inv.invoiceNumber,
      "Invoice Date": inv.invoiceDate,
      "Currency": inv.currency || "USD",
      "Tax Amount": inv.taxAmount || 0,
      "Total Invoice Amount": inv.totalAmount,
      "Has Circle on Article": inv.hasCircleOnArticle ? "YES" : "NO",
      "Has Cut on Article": inv.hasCutOnArticle ? "YES" : "NO",
      "Has Short/Excess Written": inv.hasShortOrExcessWritten ? "YES" : "NO",
      "Shortage / Excess Notes": inv.shortOrExcessDetails || "None recorded",
      "Visual Marks & Cuts Detected": inv.marksAndCuts || "None detected",
    };
  });

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);

  // Set visual width for spreadsheet columns for better readability
  const summaryColWidths = [
    { wch: 30 }, // File Name
    { wch: 30 }, // Vendor Name
    { wch: 45 }, // Vendor Details
    { wch: 18 }, // Invoice Number
    { wch: 15 }, // Invoice Date
    { wch: 10 }, // Currency
    { wch: 12 }, // Tax
    { wch: 20 }, // Total Amount
    { wch: 18 }, // Has Circle
    { wch: 18 }, // Has Cut
    { wch: 22 }, // Has Short/Excess
    { wch: 35 }, // Shortage/Excess Notes
    { wch: 60 }, // Marks & Cuts
  ];
  wsSummary["!cols"] = summaryColWidths;

  XLSX.utils.book_append_sheet(wb, wsSummary, "Invoices Summary");

  // 2. Line Items Detail Sheet
  const lineItemRows = invoices.flatMap((item) => {
    const inv = item.data;
    return (inv.lineItems || []).map((line) => ({
      "Invoice Number": inv.invoiceNumber,
      "Vendor Name": inv.vendorName,
      "Item Description": line.description,
      "Quantity": line.quantity !== undefined ? line.quantity : "",
      "Unit Price": line.unitPrice !== undefined ? line.unitPrice : "",
      "Line Total Price": line.totalPrice,
      "Source File": item.fileName,
    }));
  });

  const wsLineItems = XLSX.utils.json_to_sheet(lineItemRows);
  const lineItemColWidths = [
    { wch: 18 }, // Invoice Number
    { wch: 30 }, // Vendor Name
    { wch: 50 }, // Item Description
    { wch: 10 }, // Quantity
    { wch: 12 }, // Unit Price
    { wch: 15 }, // Line Total
    { wch: 30 }, // Source File
  ];
  wsLineItems["!cols"] = lineItemColWidths;

  XLSX.utils.book_append_sheet(wb, wsLineItems, "Itemized Details");

  // Write and trigger download
  XLSX.writeFile(wb, fileName);
}
