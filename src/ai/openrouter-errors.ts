import "server-only";

export const errorMessages = {
  missing_key: [503, "יש להגדיר OPENROUTER_API_KEY בסביבת השרת המקומית."],
  unauthorized: [502, "OpenRouter דחה את המפתח או את הרשאות החשבון."],
  model_not_free: [422, "המודל המבוקש אינו וריאנט חינמי מאומת."],
  unknown_price: [422, "לא ניתן לאמת מחיר אפס עבור המודל המבוקש."],
  model_unavailable: [404, "המודל אינו זמין כרגע בהגדרות החשבון והניתוב."],
  structured_unsupported: [422, "המודל אינו מצהיר על תמיכה בפלט מובנה."],
  quota_exceeded: [429, "מכסת OpenRouter או מגבלת הקצב נוצלה. אפשר לנסות שוב מאוחר יותר."],
  payment_required: [503, "OpenRouter דורש תשלום או יתרה. הבקשה הופסקה."],
  invalid_output: [502, "תשובת המודל לא תאמה לפורמט הנדרש."],
  routing_mismatch: [502, "OpenRouter דיווח על מודל שונה או על עלות שאינה אפס."],
  output_limit: [502, "תשובת המודל נקטעה בגבול הפלט של השלב."],
  context_limit: [422, "לא ניתן להבטיח שכל ההקשר ותקציב הפלט ייכנסו בחלון המודל. בחרו מודל תואם עם חלון גדול יותר."],
  timed_out: [504, "הבקשה ל־OpenRouter חרגה מזמן ההמתנה."],
  upstream_error: [502, "OpenRouter לא החזיר תשובה תקינה."],
  invalid_request: [400, "יש לבחור מודל ולהזין הודעה באורך של עד 4,000 תווים."],
} as const;

export class OpenRouterError extends Error {
  readonly status: number;

  constructor(readonly code: keyof typeof errorMessages, readonly quotaScope?: "provider" | "model" | "unknown", message?: string, readonly diagnostics?: string[]) {
    const [status, defaultMessage] = errorMessages[code];
    super(message ?? defaultMessage);
    this.status = status;
  }
}

export function fromProviderStatus(status: number | undefined, body?: string) {
  switch (status) {
    case 401:
    case 403:
      return new OpenRouterError("unauthorized");
    case 402:
      return new OpenRouterError("payment_required");
    case 404:
    case 503:
      return new OpenRouterError("model_unavailable");
    case 408:
    case 504:
      return new OpenRouterError("timed_out");
    case 429:
      return new OpenRouterError("quota_exceeded", quotaScope(body));
    default:
      return new OpenRouterError("upstream_error");
  }
}

function quotaScope(body?: string) {
  try {
    const error = JSON.parse(body ?? "").error;
    if (typeof error?.metadata?.provider_name === "string") return "model";
    if (/free.model.*(?:per day|daily)|key.*rate limit|account.*rate limit/i.test(error?.message ?? "")) return "provider";
  } catch { /* An unclassified 429 stays unknown. */ }
  return "unknown";
}
