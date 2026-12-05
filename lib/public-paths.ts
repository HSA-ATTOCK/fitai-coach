/** Pages for visitors, shown without the app navigation. */
const PUBLIC_PATHS = [
  "/",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/two-factor",
  "/privacy",
  "/terms",
];

export const isPublicPath = (path: string) => PUBLIC_PATHS.includes(path);
