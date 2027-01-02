import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { SplashScreen } from "@capacitor/splash-screen";

export type NativePlatform = "ios" | "android" | "web";

export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getNativePlatform(): NativePlatform {
  if (typeof window === "undefined") return "web";
  try {
    const platform = Capacitor.getPlatform();
    if (platform === "ios" || platform === "android") return platform;
    return "web";
  } catch {
    return "web";
  }
}

export function isIOSNative(): boolean {
  return isNativeApp() && getNativePlatform() === "ios";
}

export function isAndroidNative(): boolean {
  return isNativeApp() && getNativePlatform() === "android";
}

export async function hapticTap(style: "light" | "medium" = "light"): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await Haptics.impact({
      style: style === "medium" ? ImpactStyle.Medium : ImpactStyle.Light,
    });
  } catch {
    // Ignore on unsupported devices
  }
}

export async function hapticSelection(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await Haptics.selectionChanged();
  } catch {
    // Ignore on unsupported devices
  }
}

export async function hapticSuccess(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await Haptics.notification({ type: NotificationType.Success });
  } catch {
    // Ignore on unsupported devices
  }
}

export async function hapticWarning(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await Haptics.notification({ type: NotificationType.Warning });
  } catch {
    // Ignore on unsupported devices
  }
}

export async function syncNativeSystemBars(theme: "light" | "dark"): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await SystemBars.setStyle({
      style: theme === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
    });
  } catch {
    // Ignore if SystemBars plugin is unavailable
  }
}

let splashHidden = false;
export async function hideNativeSplashScreen(): Promise<void> {
  if (!isNativeApp() || splashHidden) return;
  splashHidden = true;
  try {
    await SplashScreen.hide({ fadeOutDuration: 250 });
  } catch {
    // Ignore if splash screen is already hidden
  }
}
