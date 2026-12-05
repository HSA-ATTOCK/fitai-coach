/** Where to go once signed out. Deleting an account sets its own page. */
let destination = "/login";

export const afterSignOut = () => destination;

export function setAfterSignOut(path: string) {
  destination = path;
}
