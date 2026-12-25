import { unstable_isUnrecognizedActionError } from "next/navigation";

/** Shown with a Reload button by ErrorText — the installed app has none of its own. */
export const STALE_PAGE_ERROR = "The app was updated after this page was opened, so nothing was saved. Reload and try again — only a new purchase keeps what was typed.";

/**
 * Runs a server action so that a failure comes back as a message.
 *
 * An error thrown inside a transition takes the whole page down to Next's
 * "This page couldn't load" screen. Three ordinary things throw there: every
 * deploy gives the actions new ids, which a page opened earlier doesn't know;
 * the connection drops; or the server itself fails.
 */
export async function safely<T extends { ok: boolean }>(
  action: () => Promise<T>,
): Promise<T | { ok: false; error: string }> {
  try {
    return await action();
  } catch (error) {
    console.error(error);
    if (unstable_isUnrecognizedActionError(error)) return { ok: false, error: STALE_PAGE_ERROR };
    // Only an error from the server carries a digest.
    if (error instanceof Error && "digest" in error) {
      return { ok: false, error: "Something went wrong on the server. Check the details and try again." };
    }
    // The request may have arrived and only the answer been lost, so don't
    // invite a second save of the same bill.
    return {
      ok: false,
      error: "No answer from the server. Check your internet, and check whether this was saved before trying again.",
    };
  }
}
