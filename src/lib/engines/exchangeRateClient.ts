import { CapacitorHttp } from "@capacitor/core";
import { isNativeApp } from "@/lib/mobile/capacitor";
import {
  BCH_DAILY_XLSX_URL,
  ER_API_FALLBACK_URL,
  parseBchDailyWorkbook,
} from "./bchExchangeRate";
import { DEFAULT_USD_TO_HNL, round4 } from "./currency";

export interface ExchangeRateClientResponse {
  usdToHnl: number;
  buyRate: number;
  sellRate: number;
  rateDate: string | null;
  matchedRequestedMonth: boolean;
  source: "bch" | "auto" | "fallback";
  sourceName: string;
  fetchedAt: string;
}

const DEFAULT_API_BASE_URL = "https://budget-buddy-one-beige.vercel.app";

function getHostedApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  return (configured || DEFAULT_API_BASE_URL).replace(/\/+$/, "");
}

function buildQuery(year?: number, month?: number): string {
  if (
    year !== undefined &&
    month !== undefined &&
    Number.isInteger(year) &&
    Number.isInteger(month)
  ) {
    return `?year=${year}&month=${month}`;
  }
  return "";
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function fetchLiveExchangeRate(
  year?: number,
  month?: number
): Promise<ExchangeRateClientResponse | null> {
  const query = buildQuery(year, month);

  if (!isNativeApp()) {
    try {
      const res = await fetch(`/api/exchange-rate${query}`);
      if (!res.ok) return null;
      return (await res.json()) as ExchangeRateClientResponse;
    } catch {
      return null;
    }
  }

  const fetchedAt = new Date().toISOString();

  // 1. Hosted Vercel API endpoint (lightweight cached JSON)
  try {
    const res = await fetch(`${getHostedApiBaseUrl()}/api/exchange-rate${query}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const data = (await res.json()) as ExchangeRateClientResponse;
      if (data && Number.isFinite(Number(data.usdToHnl))) {
        return data;
      }
    }
  } catch {
    // Fall through to native HTTP direct sources
  }

  // 2. Fallback 1: Official BCH daily Excel workbook via CapacitorHttp (bypasses WebView CORS)
  try {
    const bchRes = await CapacitorHttp.get({
      url: BCH_DAILY_XLSX_URL,
      headers: { "User-Agent": "BudgetBuddy/1.0" },
      responseType: "arraybuffer",
      connectTimeout: 8000,
      readTimeout: 8000,
    });
    if (bchRes.status >= 200 && bchRes.status < 300 && typeof bchRes.data === "string") {
      const bytes = base64ToUint8Array(bchRes.data);
      const parsed = parseBchDailyWorkbook(bytes, year, month);
      if (parsed) {
        return {
          usdToHnl: parsed.sellRate,
          buyRate: parsed.buyRate,
          sellRate: parsed.sellRate,
          rateDate: parsed.rateDate,
          matchedRequestedMonth: parsed.matchedRequestedMonth,
          source: "bch",
          sourceName: "Banco Central de Honduras",
          fetchedAt,
        };
      }
    }
  } catch {
    // Fall through to ExchangeRate-API
  }

  // 3. Fallback 2: open.er-api.com via CapacitorHttp
  try {
    const erRes = await CapacitorHttp.get({
      url: ER_API_FALLBACK_URL,
      connectTimeout: 5000,
      readTimeout: 5000,
    });
    if (erRes.status >= 200 && erRes.status < 300 && erRes.data) {
      const json = (
        typeof erRes.data === "string" ? JSON.parse(erRes.data) : erRes.data
      ) as { rates?: { HNL?: unknown } };
      const hnl = Number(json?.rates?.HNL);
      if (Number.isFinite(hnl) && hnl > 10 && hnl < 100) {
        const rounded = round4(hnl);
        return {
          usdToHnl: rounded,
          buyRate: rounded,
          sellRate: rounded,
          rateDate: fetchedAt.slice(0, 10),
          matchedRequestedMonth: false,
          source: "auto",
          sourceName: "ExchangeRate-API",
          fetchedAt,
        };
      }
    }
  } catch {
    // Fall through to built-in snapshot
  }

  // 4. Fallback 3: built-in snapshot
  return {
    usdToHnl: DEFAULT_USD_TO_HNL,
    buyRate: DEFAULT_USD_TO_HNL,
    sellRate: DEFAULT_USD_TO_HNL,
    rateDate: null,
    matchedRequestedMonth: false,
    source: "fallback",
    sourceName: "Default Snapshot",
    fetchedAt,
  };
}
