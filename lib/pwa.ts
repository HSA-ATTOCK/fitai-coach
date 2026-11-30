/** iPhone and iPad screens with a launch image: width, height, pixel ratio. */
const SCREENS = [
  [440, 956, 3], [430, 932, 3], [428, 926, 3], [420, 912, 3], [414, 896, 3],
  [414, 896, 2], [402, 874, 3], [393, 852, 3], [390, 844, 3], [375, 812, 3],
  [375, 667, 2], [744, 1133, 2], [810, 1080, 2], [820, 1180, 2], [834, 1194, 2],
  [1024, 1366, 2],
] as const;

/** Shown by iPhones and iPads while the installed app opens. */
export const startupImages = SCREENS.map(([width, height, ratio]) => ({
  url: `/splash/${width}x${height}@${ratio}.png`,
  media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
}));

/** The event with which Chrome, Edge and Samsung Internet offer to install. */
interface InstallEvent extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    fitaiInstall?: InstallEvent | null;
  }
}

const CHANGED = "fitai:install";

/**
 * Runs in the page's head: the browser can make its offer before the app has
 * started, and makes it only once.
 */
export const captureInstallScript = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.fitaiInstall=e;dispatchEvent(new Event("${CHANGED}"))});addEventListener("appinstalled",function(){window.fitaiInstall=null;dispatchEvent(new Event("${CHANGED}"))})`;

export function onInstallChange(callback: () => void) {
  const standalone = window.matchMedia("(display-mode: standalone)");
  window.addEventListener(CHANGED, callback);
  standalone.addEventListener("change", callback);

  return () => {
    window.removeEventListener(CHANGED, callback);
    standalone.removeEventListener("change", callback);
  };
}

/** Opened from its icon, not in a browser tab. */
export function isInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

export type InstallWay = "installed" | "prompt" | "ios" | "menu";

/** How this browser can put the app on the home screen. */
export function installWay(): InstallWay {
  if (isInstalled()) return "installed";
  if (window.fitaiInstall) return "prompt";

  // iPads say that they are Macs, but Macs have no touch screen.
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

  return ios ? "ios" : "menu";
}

/** Shows the browser's own question, once. False if it cannot be shown. */
export async function askToInstall() {
  const offer = window.fitaiInstall;
  if (!offer) return false;

  window.fitaiInstall = null;
  try {
    await offer.prompt();
    return true;
  } catch (error) {
    console.error("The install question could not be shown:", error);
    return false;
  } finally {
    window.dispatchEvent(new Event(CHANGED));
  }
}
