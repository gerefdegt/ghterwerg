export function toUserMessage(err, fallback) {
  if (typeof err === "string" && err.trim().length > 0) return err;
  if (err && typeof err === "object") {
    if (typeof err.message === "string" && err.message.trim().length > 0) return err.message;
    if (typeof err.error === "string" && err.error.trim().length > 0) return err.error;
  }
  return fallback;
}
