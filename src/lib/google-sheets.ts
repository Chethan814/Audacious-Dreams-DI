import { EnquiryFormData } from "@/lib/enquiry-schema";

export interface SheetEnquiryPayload {
  timestamp: string;
  submittedAtIST: string;
  source: string;
  fullName: string;
  email: string;
  phone: string;
  organisation: string;
  designation: string;
  enquiryType: string;
  message: string;
  secret?: string;
}

/**
 * Formats an enquiry submission and dispatches it to the configured
 * Google Apps Script Web App webhook (`GOOGLE_SHEETS_WEBHOOK_URL`).
 */
export async function appendEnquiryToGoogleSheet(
  data: EnquiryFormData
): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim();

  if (!webhookUrl) {
    console.info(
      "[ADF Google Sheets] GOOGLE_SHEETS_WEBHOOK_URL is not configured; skipping sheet sync."
    );
    return { sent: false, skipped: true };
  }

  const now = new Date();
  const submittedAtIST = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
    hour12: true,
  }).format(now);

  const payload: SheetEnquiryPayload = {
    timestamp: now.toISOString(),
    submittedAtIST,
    source: "ADF Website Enquiry Form",
    fullName: data.fullName,
    email: data.email,
    phone: data.phone,
    organisation: data.organisation,
    designation: data.designation,
    enquiryType: data.enquiryType,
    message: data.message,
  };

  const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET?.trim();
  if (secret) {
    payload.secret = secret;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    // Google Apps Script Web Apps accept POST JSON cleanly with text/plain
    // to avoid CORS/preflight quirks across Google's 302 redirect flow.
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify(payload),
      redirect: "follow",
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        sent: false,
        error: `Google Sheets webhook responded with HTTP ${response.status}`,
      };
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return {
        sent: false,
        error:
          "Google Sheets webhook returned non-JSON (check Apps Script Web app access is set to 'Anyone').",
      };
    }

    const result = (await response.json()) as {
      success?: boolean;
      error?: string;
    };
    if (result.success !== true) {
      return {
        sent: false,
        error: result.error || "Google Sheets webhook rejected the payload.",
      };
    }

    return { sent: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unknown Google Sheets network error";
    return { sent: false, error: message };
  } finally {
    clearTimeout(timeoutId);
  }
}
