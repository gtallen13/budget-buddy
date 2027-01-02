"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { App } from "@capacitor/app";
import { Keyboard } from "@capacitor/keyboard";
import type { PluginListenerHandle } from "@capacitor/core";
import {
  getNativePlatform,
  hideNativeSplashScreen,
  isAndroidNative,
  isIOSNative,
  isNativeApp,
  syncNativeSystemBars,
} from "@/lib/mobile/capacitor";
import { runTopBackHandler } from "@/lib/mobile/nativeBack";
import { useBudgetStore } from "@/store/useBudgetStore";

export function NativeShellBridge() {
  const pathname = usePathname();
  const router = useRouter();
  const hydrated = useBudgetStore((s) => s.hydrated);
  const theme = useBudgetStore((s) => s.workspace?.user.theme ?? "light");

  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const routerRef = useRef(router);
  routerRef.current = router;

  // Keep native status/navigation bar content matched to light/dark theme
  useEffect(() => {
    if (!isNativeApp()) return;
    void syncNativeSystemBars(theme);
  }, [theme]);

  // Hide native splash screen once store hydrates (with safety fallback)
  useEffect(() => {
    if (!isNativeApp()) return;
    if (hydrated) {
      void hideNativeSplashScreen();
      return;
    }
    const timer = window.setTimeout(() => {
      void hideNativeSplashScreen();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [hydrated]);

  // Native shell listeners + PWA service worker registration on web
  useEffect(() => {
    if (!isNativeApp()) {
      if (
        typeof window !== "undefined" &&
        "serviceWorker" in navigator &&
        process.env.NODE_ENV === "production"
      ) {
        navigator.serviceWorker.register("/sw.js").catch(() => {
          // Ignore registration errors in restricted browsers/previews
        });
      }
      return;
    }

    const platform = getNativePlatform();
    const root = document.documentElement;
    root.classList.add("capacitor-native", `platform-${platform}`);

    const handles: PluginListenerHandle[] = [];
    let disposed = false;

    const registerListener = async (promise: Promise<PluginListenerHandle>) => {
      try {
        const handle = await promise;
        if (disposed) {
          await handle.remove();
        } else {
          handles.push(handle);
        }
      } catch {
        // Ignore unavailable native listeners
      }
    };

    if (isIOSNative()) {
      Keyboard.setAccessoryBarVisible({ isVisible: true }).catch(() => {});
    }

    void registerListener(
      Keyboard.addListener("keyboardWillShow", () => {
        root.classList.add("keyboard-open");
        const active = document.activeElement;
        if (active instanceof HTMLElement) {
          window.setTimeout(() => {
            active.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 120);
        }
      })
    );

    void registerListener(
      Keyboard.addListener("keyboardWillHide", () => {
        root.classList.remove("keyboard-open");
      })
    );

    if (isAndroidNative()) {
      void registerListener(
        App.addListener("backButton", () => {
          if (runTopBackHandler()) return;
          if (pathnameRef.current !== "/") {
            routerRef.current.back();
            return;
          }
          App.minimizeApp().catch(() => {});
        })
      );
    }

    return () => {
      disposed = true;
      root.classList.remove("keyboard-open");
      for (const h of handles) {
        h.remove().catch(() => {});
      }
    };
  }, []);

  return null;
}
