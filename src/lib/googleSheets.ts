import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut, User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// Reuse existing Firebase App or initialize if none exists
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.addScope('https://www.googleapis.com/auth/drive.readonly');
provider.addScope('https://www.googleapis.com/auth/drive.file');
provider.addScope('https://www.googleapis.com/auth/drive');

let cachedAccessToken: string | null = null;
let isSigningIn = false;

/**
 * Initialize Google Auth listener
 */
export const initGoogleAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        // If logged in via Firebase but token lost from memory, user can trigger re-auth
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

/**
 * Trigger Google Sign In Popup with Google Sheets scope
 */
export const signInWithGoogleSheets = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to obtain Google OAuth access token');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    console.error('Google Sign In failed:', err);
    throw err;
  } finally {
    isSigningIn = false;
  }
};

/**
 * Get current Google Access Token
 */
export const getGoogleAccessToken = (): string | null => {
  return cachedAccessToken;
};

/**
 * Logout
 */
export const googleLogout = async () => {
  await signOut(auth);
  cachedAccessToken = null;
};

/**
 * Parse Spreadsheet ID and optional tab GID from Google Sheets URL or raw input
 */
export const parseSpreadsheetInput = (input: string): { spreadsheetId: string; targetGid?: string } => {
  const trimmed = input.trim();
  if (!trimmed) return { spreadsheetId: '' };

  let targetGid: string | undefined;
  const gidMatch = trimmed.match(/[?&#]gid=([0-9]+)/);
  if (gidMatch && gidMatch[1]) {
    targetGid = gidMatch[1];
  }

  // Example URL: https://docs.google.com/spreadsheets/d/1U1jRLi7bia6jbw2Fs_cXrfN-aXi00zEnvXpBkLw1gls/edit#gid=13
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_\-]+)/);
  if (match && match[1]) {
    return { spreadsheetId: match[1], targetGid };
  }

  // Clean raw ID if query params were attached directly to raw string
  const cleanRaw = trimmed.split('?')[0].split('#')[0].split('/')[0];
  return { spreadsheetId: cleanRaw, targetGid };
};

/**
 * Parse Spreadsheet ID from a full Google Sheets URL or raw ID
 */
export const parseSpreadsheetId = (input: string): string => {
  return parseSpreadsheetInput(input).spreadsheetId;
};

export interface SheetRowData {
  rowIndex: number; // 1-indexed
  branch?: string;
  docType?: string;
  invoiceNumber?: string;
  receivingStatus?: string; // e.g. "Complete Receiving"
  driveUrl?: string;
  invoiceValue?: string;
  aiAuditStatus?: "Complete Receiving" | "SSP" | "Image is Blur" | string;
  rawValues: string[];
}

/**
 * Format sheet name safely for Google Sheets A1 range notation
 */
export const formatSheetRef = (sheetName: string): string => {
  if (!sheetName) return 'Sheet1';
  // If sheet name contains spaces, quotes, or special chars, enclose in single quotes and escape existing single quotes
  if (/[\s&/\\'"\-]/.test(sheetName)) {
    const escaped = sheetName.replace(/'/g, "''");
    return `'${escaped}'`;
  }
  return sheetName;
};

/**
 * Fallback reader using Google Sheets Visualization Endpoint (works when "Anyone with link" view access is granted)
 */
export const fetchSpreadsheetValuesFromGviz = async (
  spreadsheetId: string,
  targetGid?: string
): Promise<{ title: string; sheetName: string; rows: SheetRowData[]; headers: string[]; statusColumnLetter: string }> => {
  const gvizUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:json${targetGid ? `&gid=${targetGid}` : ''}`;
  const res = await fetch(gvizUrl);
  if (!res.ok) {
    throw new Error(`Google Sheet link not accessible (Status ${res.status}). Please check link or permissions.`);
  }
  const text = await res.text();
  const jsonStart = text.indexOf('{');
  const jsonEnd = text.lastIndexOf('}');
  if (jsonStart === -1 || jsonEnd === -1) {
    throw new Error('Could not parse Google Sheet response.');
  }

  const data = JSON.parse(text.substring(jsonStart, jsonEnd + 1));
  const table = data.table || {};
  const cols = table.cols || [];
  const rowsData = table.rows || [];

  // Extract headers
  let headers: string[] = cols.map((c: any) => (c?.label || c?.id || '').trim());
  
  // Check if first row contains actual header text
  let firstRowIsHeader = false;
  if (headers.every((h) => !h || /^[A-Z]$/.test(h)) && rowsData.length > 0) {
    const firstRowVals = (rowsData[0]?.c || []).map((cell: any) => {
      if (!cell) return '';
      return cell.f !== undefined && cell.f !== null ? String(cell.f) : (cell.v !== undefined && cell.v !== null ? String(cell.v) : '');
    });
    if (firstRowVals.some((v: string) => v.length > 0)) {
      headers = firstRowVals;
      firstRowIsHeader = true;
    }
  }

  // Find status column
  let statusColIdx = headers.findIndex((h) => /ai audit|audit status|receiving status/i.test(h));
  if (statusColIdx === -1) {
    statusColIdx = headers.findIndex((h) => /status/i.test(h));
  }
  if (statusColIdx === -1) {
    statusColIdx = 9; // Column J
  }
  const statusColumnLetter = String.fromCharCode(65 + Math.min(statusColIdx, 25));

  const startIdx = firstRowIsHeader ? 1 : 0;
  const rows: SheetRowData[] = rowsData.slice(startIdx).map((r: any, idx: number) => {
    const cells = r?.c || [];
    const rawValues: string[] = cells.map((cell: any) => {
      if (!cell) return '';
      return cell.f !== undefined && cell.f !== null ? String(cell.f) : (cell.v !== undefined && cell.v !== null ? String(cell.v) : '');
    });

    return {
      rowIndex: idx + (firstRowIsHeader ? 2 : 1),
      branch: rawValues[2] || rawValues[0] || '',
      docType: rawValues[3] || rawValues[1] || '',
      invoiceNumber: rawValues[4] || rawValues[2] || '',
      receivingStatus: rawValues[5] || '',
      driveUrl: rawValues[6] || '',
      invoiceValue: rawValues[8] || rawValues[7] || '',
      aiAuditStatus: rawValues[statusColIdx] || rawValues[9] || rawValues[5] || rawValues[rawValues.length - 1] || '',
      rawValues,
    };
  });

  return {
    title: 'POD & GRN Tracker',
    sheetName: targetGid ? `Tab (gid=${targetGid})` : 'Sheet1',
    rows,
    headers,
    statusColumnLetter,
  };
};

/**
 * Read values from Google Sheet
 */
export const fetchSpreadsheetValues = async (
  spreadsheetId: string,
  accessToken: string,
  targetGid?: string,
  range = 'A1:Z500'
): Promise<{ title: string; sheetName: string; rows: SheetRowData[]; headers: string[]; statusColumnLetter: string }> => {
  try {
    // 1. Get Metadata for title and sheet tabs via Google Sheets REST API
    const metaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,sheets.properties`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!metaRes.ok) {
      const err = await metaRes.json().catch(() => ({}));
      if (metaRes.status === 404) {
        // Fallback to gviz endpoint if REST API returns 404 due to organization/scope restrictions
        console.warn('API v4 404 received, attempting gviz fallback reader...');
        return await fetchSpreadsheetValuesFromGviz(spreadsheetId, targetGid);
      }
      throw new Error(err.error?.message || `Failed to fetch sheet metadata (Status ${metaRes.status})`);
    }
    const metaData = await metaRes.json();
    const title = metaData.properties?.title || 'POD & GRN Tracker';
    
    const sheetsList: Array<{ properties: { sheetId: number; title: string } }> = metaData.sheets || [];
    let actualSheetName = sheetsList[0]?.properties?.title || 'Sheet1';

    if (targetGid) {
      const numGid = parseInt(targetGid, 10);
      const matchedSheet = sheetsList.find((s) => s.properties?.sheetId === numGid);
      if (matchedSheet?.properties?.title) {
        actualSheetName = matchedSheet.properties.title;
      }
    }

    const safeRef = formatSheetRef(actualSheetName);

    // 2. Fetch values
    const valuesRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(safeRef)}!${range}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!valuesRes.ok) {
      const err = await valuesRes.json().catch(() => ({}));
      throw new Error(err.error?.message || `Failed to fetch spreadsheet rows (Status ${valuesRes.status})`);
    }
    const data = await valuesRes.json();
    const valueRows: string[][] = data.values || [];

    if (valueRows.length === 0) {
      return { title, sheetName: actualSheetName, rows: [], headers: [], statusColumnLetter: 'J' };
    }

    const headers = valueRows[0] || [];
    
    // Find column letter for AI Audit Status or Status header
    let statusColIdx = headers.findIndex((h) => /ai audit|audit status|receiving status/i.test(h));
    if (statusColIdx === -1) {
      statusColIdx = headers.findIndex((h) => /status/i.test(h));
    }
    if (statusColIdx === -1) {
      statusColIdx = 9; // Column J
    }
    const statusColumnLetter = String.fromCharCode(65 + Math.min(statusColIdx, 25));

    const rows: SheetRowData[] = valueRows.slice(1).map((row, idx) => ({
      rowIndex: idx + 2, // 1-based, accounting for header at row 1
      branch: row[2] || row[0] || '',
      docType: row[3] || row[1] || '',
      invoiceNumber: row[4] || row[2] || '',
      receivingStatus: row[5] || '',
      driveUrl: row[6] || '',
      invoiceValue: row[8] || row[7] || '',
      aiAuditStatus: row[statusColIdx] || row[9] || row[5] || row[row.length - 1] || '',
      rawValues: row,
    }));

    return { title, sheetName: actualSheetName, rows, headers, statusColumnLetter };
  } catch (err: any) {
    console.warn('Google Sheets API error, trying fallback reader:', err);
    try {
      return await fetchSpreadsheetValuesFromGviz(spreadsheetId, targetGid);
    } catch (fallbackErr: any) {
      throw err;
    }
  }
};

/**
 * Update AI Audit Status column for a specific row in Google Sheet
 */
export const updateSheetRowStatus = async (
  spreadsheetId: string,
  accessToken: string,
  rowIndex: number,
  statusColumnLetter = 'J',
  statusValue: "Complete Receiving" | "SSP" | "Image is Blur",
  sheetName?: string
): Promise<boolean> => {
  let targetSheet = sheetName;
  if (!targetSheet) {
    try {
      const metaRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (metaRes.ok) {
        const metaData = await metaRes.json();
        targetSheet = metaData.sheets?.[0]?.properties?.title;
      }
    } catch (e) {
      console.warn('Could not fetch sheet metadata for updateSheetRowStatus:', e);
    }
  }
  targetSheet = targetSheet || 'Sheet1';
  const safeRef = formatSheetRef(targetSheet);
  const cellRange = `${safeRef}!${statusColumnLetter}${rowIndex}`;

  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(cellRange)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: [[statusValue]],
      }),
    }
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to update cell ${cellRange}`);
  }
  return true;
};

/**
 * Sync extracted invoices into Google Sheet (append or batch update)
 */
export const syncInvoicesToSheet = async (
  spreadsheetId: string,
  accessToken: string,
  invoices: Array<{
    branch?: string;
    invoiceType?: string;
    invoiceNumber: string;
    receivingStatus: string;
    fileUrl?: string;
    totalAmount: number;
    aiAuditStatus: "Complete Receiving" | "SSP" | "Image is Blur";
  }>,
  sheetName?: string
): Promise<number> => {
  let targetSheet = sheetName;
  if (!targetSheet) {
    try {
      const metaRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (metaRes.ok) {
        const metaData = await metaRes.json();
        targetSheet = metaData.sheets?.[0]?.properties?.title;
      }
    } catch (e) {
      console.warn('Could not fetch sheet metadata for syncInvoicesToSheet:', e);
    }
  }
  targetSheet = targetSheet || 'Sheet1';
  const safeRef = formatSheetRef(targetSheet);

  const rowsToAppend = invoices.map((inv) => [
    "", // A
    "", // B
    inv.branch || "Head Office", // C Branch
    inv.invoiceType || "Tax Invoice", // D Invoice / Delivery Challan
    inv.invoiceNumber, // E Invoice Number
    inv.receivingStatus || "Complete Receiving", // F
    inv.fileUrl || "", // G Link
    inv.invoiceNumber.substring(0, 4) || "IN26", // H Prefix
    inv.totalAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 }), // I Invoice Value
    inv.aiAuditStatus, // J AI Audit Status
  ]);

  const range = `${safeRef}!A:J`;

  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: rowsToAppend,
      }),
    }
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `Failed to sync rows to Google Sheet`);
  }

  const result = await response.json();
  return result.updates?.updatedRows || rowsToAppend.length;
};
