import { NextRequest, NextResponse } from "next/server";
import {
  BCH_DAILY_XLSX_URL,
  ER_API_FALLBACK_URL,
  parseBchDailyWorkbook,
} from "@/lib/engines/bchExchangeRate";
import { DEFAULT_USD_TO_HNL, round4 } from "@/lib/engines/currency";

export const revalidate = 21600; // 6 hours

export interface ExchangeRateApiResponse {
  usdToHnl: number;
  buyRate: number;
  sellRate: number;
  rateDate: string | null;
  matchedRequestedMonth: boolean;
  source: "bch" | "auto" | "fallback";
  sourceName: string;
  fetchedAt: string;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const CACHE_HEADERS = {
  ...CORS_HEADERS,
  "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function parseYearMonth(request: NextRequest): { year?: number; month?: number } {
  const rawYear = request.nextUrl.searchParams.get("year");
  const rawMonth = request.nextUrl.searchParams.get("month");
  const year = rawYear ? Number(rawYear) : NaN;
  const month = rawMonth ? Number(rawMonth) : NaN;
  if (
    Number.isInteger(year) &&
    year >= 2000 &&
    year <= 2200 &&
    Number.isInteger(month) &&
    month >= 1 &&
    month <= 12
  ) {
    return { year, month };
  }
  return {};
}

export async function GET(request: NextRequest) {
  const { year, month } = parseYearMonth(request);
  const fetchedAt = new Date().toISOString();

  // Primary source: Official Banco Central de Honduras daily Excel workbook
  try {
    const bchRes = await fetch(BCH_DAILY_XLSX_URL, {
      headers: { "User-Agent": "BudgetBuddy/1.0" },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 21600 },
    });
    if (bchRes.ok) {
      const arrayBuffer = await bchRes.arrayBuffer();
      const parsed = parseBchDailyWorkbook(arrayBuffer, year, month);
      if (parsed) {
        const body: ExchangeRateApiResponse = {
          usdToHnl: parsed.sellRate, // Default to BCH Venta
          buyRate: parsed.buyRate,
          sellRate: parsed.sellRate,
          rateDate: parsed.rateDate,
          matchedRequestedMonth: parsed.matchedRequestedMonth,
          source: "bch",
          sourceName: "Banco Central de Honduras",
          fetchedAt,
        };
        return NextResponse.json(body, { headers: CACHE_HEADERS });
      }
    }
  } catch (err) {
    console.warn("BCH exchange rate fetch failed, falling back:", err);
  }

  // Fallback 1: open.er-api.com (keyless daily USD/HNL feed)
  try {
    const erRes = await fetch(ER_API_FALLBACK_URL, {
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 21600 },
    });
    if (erRes.ok) {
      const json = (await erRes.json()) as { rates?: { HNL?: unknown } };
      const hnl = Number(json?.rates?.HNL);
      if (Number.isFinite(hnl) && hnl > 10 && hnl < 100) {
        const rounded = round4(hnl);
        const body: ExchangeRateApiResponse = {
          usdToHnl: rounded,
          buyRate: rounded,
          sellRate: rounded,
          rateDate: fetchedAt.slice(0, 10),
          matchedRequestedMonth: false,
          source: "auto",
          sourceName: "ExchangeRate-API",
          fetchedAt,
        };
        return NextResponse.json(body, { headers: CACHE_HEADERS });
      }
    }
  } catch (err) {
    console.warn("ExchangeRate-API fallback failed:", err);
  }

  // Fallback 2: built-in snapshot
  const body: ExchangeRateApiResponse = {
    usdToHnl: DEFAULT_USD_TO_HNL,
    buyRate: DEFAULT_USD_TO_HNL,
    sellRate: DEFAULT_USD_TO_HNL,
    rateDate: null,
    matchedRequestedMonth: false,
    source: "fallback",
    sourceName: "Default Snapshot",
    fetchedAt,
  };
  return NextResponse.json(body, { headers: CACHE_HEADERS });
}
