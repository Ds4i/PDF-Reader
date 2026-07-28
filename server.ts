import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

// Ensure the dev server runs on port 3000
const PORT = 3000;

async function startServer() {
  const app = express();

  // Increase the payload size limit for bulk PDF base64 uploads
  app.use(express.json({ limit: "100mb" }));
  app.use(express.urlencoded({ limit: "100mb", extended: true }));

  // Shared server-side Gemini client
  let ai: GoogleGenAI | null = null;
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey && apiKey !== "MY_GEMINI_API_KEY") {
    try {
      ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
    } catch (e) {
      console.error("Failed to initialize Gemini client with key:", e);
    }
  } else {
    console.warn("GEMINI_API_KEY is not configured or has placeholder value.");
  }

  // API endpoint for analyzing a PDF with Gemini
  app.post("/api/analyze-pdf", async (req, res) => {
    try {
      const { fileBase64, fileName } = req.body;

      if (!fileBase64) {
        return res.status(400).json({ error: "No PDF data provided" });
      }

      if (!ai) {
        return res.status(500).json({
          error: "Gemini API client is not initialized. Please configure GEMINI_API_KEY in Settings > Secrets.",
          isConfigError: true
        });
      }

      // Prepare parts for the prompt. We send the raw PDF base64 data to Gemini.
      const pdfPart = {
        inlineData: {
          data: fileBase64,
          mimeType: "application/pdf",
        },
      };

      const promptPart = {
        text: `You are an expert document examiner and logistics/invoice specialist. Your goal is to analyze this PDF invoice in detail.
        
This invoice possesses physical, visual, or identification marks, which are extremely important for tracking, compliance, or logistics analysis.
Look carefully for and extract only the following specific marks to help partition the invoices:
1. CIRCLES ON ARTICLE NAME: Check if there are circular pen marks, hand-drawn loops, cross pen-marks, or highlighting bubbles around or marking any of the article/item names. (hasCircleOnArticle)
2. CUTS ON ARTICLE NAME: Check if there are physical slashes, horizontal/vertical cut lines, crop marks, or trim markings crossing directly through or touching any of the article/item names. (hasCutOnArticle)
3. SHORT OR EXCESS OF ARTICLES: Look for any handwritten notations, markers, scribbles, or printed alerts at the bottom of the page, margins, or near the items indicating shortage (e.g., 'short 5', 'missing', 'short of') or excess (e.g., 'excess 2', 'surplus', 'extra') of articles. (hasShortOrExcessWritten, shortOrExcessDetails)

★ CRITICAL DIRECTIVE — STAMPS AND SIGNATURES MUST BE AVOIDED AND IGNORED:
Do NOT read, detect, extract, or report stamps (such as 'PAID' stamps, 'RECEIVED' stamps, verification stamps, or company seals) or signatures (handwritten signatures, manager signs, initials, or digital signature boxes) on the PDF. These elements must be explicitly ignored and bypassed. Do NOT count stamps or signatures as circles, cuts, or short/excess markings.

★ AI AUDIT CLASSIFICATION OPTIONS (MUST SELECT EXACTLY ONE FOR aiAuditStatus):
1. "Image is Blur": Set if the image or PDF is blurry, corrupted, low-resolution, obscured, or unreadable so key invoice text cannot be extracted with confidence.
2. "SSP": Set if there is ANY discrepancy found in the invoice (e.g., physical circles/cuts, handwritten short/excess notes, line item total math mismatch, missing invoice number, vendor discrepancies, or tax mismatches).
3. "Complete Receiving": Set ONLY if the invoice is crisp and readable AND contains ZERO discrepancies, zero cuts/circles, zero short/excess notes, and correct arithmetic.

In addition, extract standard fields:
- Vendor company name
- Vendor details (address, tax registration number, email/phone if visible)
- Invoice number / identifier
- Invoice date (normalized to YYYY-MM-DD if possible)
- Total Invoice amount
- Tax/VAT amount (if listed, default to 0)
- Currency (e.g. USD, EUR, INR)
- Marks and cuts: Provide a highly descriptive overview of ONLY the detected cross marks, circles, cut marks, or short/excess handwritten notations. Make sure there is NO mention of stamps or signatures.
- Line items: An array containing the description, quantity, unit price, and total price of each item or service listed on the invoice.`,
      };

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: { parts: [pdfPart, promptPart] },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              vendorName: { type: Type.STRING, description: "Name of the vendor/seller company" },
              vendorDetails: { type: Type.STRING, description: "Vendor details like address, tax registration number, contact" },
              invoiceNumber: { type: Type.STRING, description: "The invoice number or unique ID" },
              invoiceDate: { type: Type.STRING, description: "Invoice date in YYYY-MM-DD format" },
              totalAmount: { type: Type.NUMBER, description: "Total invoice amount including tax" },
              taxAmount: { type: Type.NUMBER, description: "Tax or VAT amount listed" },
              currency: { type: Type.STRING, description: "Currency symbol or abbreviation (e.g., USD, EUR, INR)" },
              marksAndCuts: { 
                type: Type.STRING, 
                description: "Description of detected cross marks, circles, cut marks, or short/excess handwritten notations. Explicitly DO NOT include stamps or signatures." 
              },
              hasCircleOnArticle: { type: Type.BOOLEAN, description: "True if there are circles, loops or bubbles drawn over/around any article or item names" },
              hasCutOnArticle: { type: Type.BOOLEAN, description: "True if there are physical slash lines, trim lines, or crop cuts passing through/intersecting article or item names" },
              hasShortOrExcessWritten: { type: Type.BOOLEAN, description: "True if there are handwritten/printed marks indicating a short or excess quantity of articles anywhere" },
              shortOrExcessDetails: { type: Type.STRING, description: "Details of what is short or excess (e.g., 'Frozen Peas: short 5 boxes') as annotated" },
              isImageBlur: { type: Type.BOOLEAN, description: "True if document is blurry, unreadable, or low quality" },
              hasDiscrepancy: { type: Type.BOOLEAN, description: "True if there is any discrepancy in math, physical marks, or missing data" },
              discrepancyReason: { type: Type.STRING, description: "Reason for the discrepancy or blur state" },
              aiAuditStatus: { type: Type.STRING, description: "Must be exactly 'Complete Receiving', 'SSP', or 'Image is Blur'" },
              lineItems: {
                type: Type.ARRAY,
                description: "Array of items listed in the invoice",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    description: { type: Type.STRING, description: "Description of the item" },
                    quantity: { type: Type.NUMBER, description: "Quantity purchased" },
                    unitPrice: { type: Type.NUMBER, description: "Price per unit" },
                    totalPrice: { type: Type.NUMBER, description: "Total price of the line item" }
                  },
                  required: ["description", "totalPrice"]
                }
              }
            },
            required: ["vendorName", "invoiceNumber", "totalAmount", "marksAndCuts", "hasCircleOnArticle", "hasCutOnArticle", "hasShortOrExcessWritten"]
          }
        }
      });

      const text = response.text;
      if (!text) {
        return res.status(500).json({ error: "Empty response received from Gemini" });
      }

      // Parse and return the structured JSON
      const parsedData = JSON.parse(text.trim());
      res.json({ success: true, data: parsedData });

    } catch (error: any) {
      console.error("PDF analysis error:", error);
      res.status(500).json({ 
        error: error.message || "An error occurred during PDF analysis", 
        details: error.stack 
      });
    }
  });

  // Serve static files in production, mount Vite in development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
