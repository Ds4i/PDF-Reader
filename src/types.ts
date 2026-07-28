export interface LineItem {
  description: string;
  quantity?: number;
  unitPrice?: number;
  totalPrice: number;
}

export interface ExtractedInvoice {
  vendorName: string;
  vendorDetails: string;
  invoiceNumber: string;
  invoiceDate: string;
  totalAmount: number;
  taxAmount: number;
  currency: string;
  marksAndCuts: string;
  lineItems: LineItem[];
  
  // Custom Partition Criteria
  hasCircleOnArticle: boolean;
  hasCutOnArticle: boolean;
  hasShortOrExcessWritten: boolean;
  shortOrExcessDetails?: string;

  // AI Audit Status fields
  isImageBlur?: boolean;
  hasDiscrepancy?: boolean;
  discrepancyReason?: string;
  aiAuditStatus?: "Complete Receiving" | "SSP" | "Image is Blur";
}

export interface QueueItem {
  id: string;
  fileName: string;
  fileSize: number;
  status: "idle" | "uploading" | "analyzing" | "completed" | "failed";
  progress: number;
  error?: string;
  extractedData?: ExtractedInvoice;
  fileBase64?: string;
  isMock?: boolean;
}

// Preset samples designed specifically for the 3 visual/handwritten markup criteria
export const SAMPLE_TEMPLATES: { name: string; description: string; data: ExtractedInvoice }[] = [
  {
    name: "Alpha Distributing & Retail",
    description: "Case 1: Features circular pen ink marks drawn directly on the primary article item names.",
    data: {
      vendorName: "Alpha Distributing & Retail Corp.",
      vendorDetails: "102 Logistics Center Road, Hub 4, Chicago, IL. Tax ID: US-1192837. Email: receive@alphadist.com",
      invoiceNumber: "AD-2026-9912",
      invoiceDate: "2026-07-15",
      totalAmount: 1450.00,
      taxAmount: 120.00,
      currency: "USD",
      marksAndCuts: "★ PHYSICAL MARKS DETECTED: Blue ink circular outlines have been hand-drawn around 'Ultra-Core Copper Piping' and 'Heavy-Duty Brass Adapters' on the invoice table to highlight audited line items.",
      hasCircleOnArticle: true,
      hasCutOnArticle: false,
      hasShortOrExcessWritten: false,
      shortOrExcessDetails: "",
      hasDiscrepancy: true,
      aiAuditStatus: "SSP",
      lineItems: [
        { description: "Ultra-Core Copper Piping (circled in blue)", quantity: 20, unitPrice: 45.00, totalPrice: 900.00 },
        { description: "Heavy-Duty Brass Adapters (circled in blue)", quantity: 50, unitPrice: 11.00, totalPrice: 550.00 }
      ]
    }
  },
  {
    name: "Apex Manufacturing Solutions",
    description: "Case 2: Contains laser-cut/cutter marks intersecting the second and third article names.",
    data: {
      vendorName: "Apex Manufacturing Solutions Ltd.",
      vendorDetails: "Forge Works Industrial Estate, Birmingham, UK. VAT: GB551223",
      invoiceNumber: "AMS-77810-D",
      invoiceDate: "2026-07-16",
      totalAmount: 3820.50,
      taxAmount: 636.75,
      currency: "GBP",
      marksAndCuts: "★ PHYSICAL MARKS DETECTED: A clean sharp knife cut / slash mark is visible on the paper sheet, intersecting through the words 'Galvanized Sheet Plates' on line 2.",
      hasCircleOnArticle: false,
      hasCutOnArticle: true,
      hasShortOrExcessWritten: false,
      shortOrExcessDetails: "",
      hasDiscrepancy: true,
      aiAuditStatus: "SSP",
      lineItems: [
        { description: "Stainless Steel Brackets (3mm)", quantity: 100, unitPrice: 15.00, totalPrice: 1500.00 },
        { description: "Galvanized Sheet Plates (slash/cut across text)", quantity: 45, unitPrice: 38.00, totalPrice: 1710.00 },
        { description: "Industrial Rivets & Screws (Box of 500)", quantity: 5, unitPrice: 122.10, totalPrice: 610.50 }
      ]
    }
  },
  {
    name: "Metro Foods & Cold Chain",
    description: "Case 3: Handwritten note 'SHORT 5 CASES' and 'EXCESS 2 PKTS' inscribed at the bottom margin.",
    data: {
      vendorName: "Metro Foods Wholesale",
      vendorDetails: "Gate 12, Terminal Market, Okhla, New Delhi, India. GSTIN: 07AAAFM1092M1ZO",
      invoiceNumber: "MF/JUL/2610",
      invoiceDate: "2026-07-18",
      totalAmount: 48900,
      taxAmount: 2400,
      currency: "INR",
      marksAndCuts: "★ PHYSICAL MARKS DETECTED: Handwritten marker scribble found in bottom-right margin reading: 'Shortage detected: Checked on gate, 5 boxes of Frozen Peas missing. Excess found: 2 extra boxes of Sweet Corn delivered.'",
      hasCircleOnArticle: false,
      hasCutOnArticle: false,
      hasShortOrExcessWritten: true,
      shortOrExcessDetails: "Frozen Peas: Short 5 Boxes; Sweet Corn: Excess 2 Boxes. Annotated at the bottom of page.",
      hasDiscrepancy: true,
      aiAuditStatus: "SSP",
      lineItems: [
        { description: "Frozen Peas (1kg Packs) - Short 5 Boxes", quantity: 50, unitPrice: 320, totalPrice: 16000 },
        { description: "Sweet Corn Cups (Pack of 24) - Excess 2 Boxes", quantity: 30, unitPrice: 850, totalPrice: 25500 },
        { description: "Diced Carrots Deep-Freeze Bags", quantity: 20, unitPrice: 370, totalPrice: 7400 }
      ]
    }
  },
  {
    name: "Clean Verified Invoice (No Discrepancy)",
    description: "Case 4: Completely clear document with zero physical marks or discrepancies.",
    data: {
      vendorName: "Prasuma Cold Chain & Logistics",
      vendorDetails: "Plot 42, Sector 18, Gurugram, Haryana, India. GSTIN: 06AABCP1204K1ZX",
      invoiceNumber: "IN26AS3700020",
      invoiceDate: "2026-07-20",
      totalAmount: 96242.95,
      taxAmount: 14678.58,
      currency: "INR",
      marksAndCuts: "✓ NO DISCREPANCIES DETECTED: Clean document. All items verified against gate pass, zero physical cuts, zero circles, and verified arithmetic.",
      hasCircleOnArticle: false,
      hasCutOnArticle: false,
      hasShortOrExcessWritten: false,
      shortOrExcessDetails: "",
      hasDiscrepancy: false,
      aiAuditStatus: "Complete Receiving",
      lineItems: [
        { description: "Pork Momos Spicy Schezwan 500g", quantity: 200, unitPrice: 280.00, totalPrice: 56000.00 },
        { description: "Chicken Bao Buns Steamed 400g", quantity: 150, unitPrice: 170.42, totalPrice: 25563.00 }
      ]
    }
  }
];
