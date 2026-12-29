import * as XLSX from "xlsx";
import { round4 } from "./currency";

export const BCH_DAILY_XLSX_URL =
  "https://www.bch.hn/estadisticos/GIE/LIBTipo%20de%20cambio/Precio%20Promedio%20Diario%20del%20D%C3%B3lar.xlsx";

export const ER_API_FALLBACK_URL = "https://open.er-api.com/v6/latest/USD";

export interface BchParsedRate {
  buyRate: number; // Compra / TCR
  sellRate: number; // Venta
  rateDate: string; // YYYY-MM-DD
  matchedRequestedMonth: boolean;
}

/**
 * Converts an Excel serial date number (1900 date system, accounting for the
 * Lotus 1-2-3 leap-year bug) into a YYYY-MM-DD ISO date string.
 */
export function excelSerialToIsoDate(serial: number): string {
  const utcMs = Date.UTC(1899, 11, 30) + Math.round(serial) * 86_400_000;
  return new Date(utcMs).toISOString().slice(0, 10);
}

interface DailyRow {
  rateDate: string;
  buyRate: number;
  sellRate: number;
}

/**
 * Parses Banco Central de Honduras' official daily USD/HNL Excel workbook
 * (`Precio Promedio Diario del Dólar.xlsx`) and returns either the latest
 * entry for the requested month or the most recent entry available.
 */
export function parseBchDailyWorkbook(
  buffer: ArrayBuffer | Uint8Array,
  targetYear?: number,
  targetMonth?: number
): BchParsedRate | null {
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const workbook = XLSX.read(data, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return null;

  const sheet = workbook.Sheets[firstSheetName];
  if (!sheet) return null;

  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true });
  const entries: DailyRow[] = [];

  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 3) continue;
    const rawSerial = row[0];
    if (typeof rawSerial !== "number" || !Number.isFinite(rawSerial)) continue;
    if (rawSerial < 36500 || rawSerial > 80000) continue;

    const buy = Number(row[1]);
    const sell = Number(row[2]);
    if (!Number.isFinite(buy) || !Number.isFinite(sell)) continue;
    if (buy <= 10 || buy >= 100 || sell <= 10 || sell >= 100) continue;

    entries.push({
      rateDate: excelSerialToIsoDate(rawSerial),
      buyRate: round4(buy),
      sellRate: round4(sell),
    });
  }

  if (entries.length === 0) return null;

  // Sort chronologically just in case rows ever arrive out of order
  entries.sort((a, b) => a.rateDate.localeCompare(b.rateDate));

  if (
    targetYear !== undefined &&
    targetMonth !== undefined &&
    Number.isInteger(targetYear) &&
    Number.isInteger(targetMonth) &&
    targetMonth >= 1 &&
    targetMonth <= 12
  ) {
    const prefix = `${targetYear}-${String(targetMonth).padStart(2, "0")}`;
    const matching = entries.filter((e) => e.rateDate.startsWith(prefix));
    if (matching.length > 0) {
      const picked = matching[matching.length - 1];
      return {
        buyRate: picked.buyRate,
        sellRate: picked.sellRate,
        rateDate: picked.rateDate,
        matchedRequestedMonth: true,
      };
    }
  }

  const latest = entries[entries.length - 1];
  return {
    buyRate: latest.buyRate,
    sellRate: latest.sellRate,
    rateDate: latest.rateDate,
    matchedRequestedMonth: false,
  };
}
