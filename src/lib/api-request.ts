import { NextResponse } from "next/server";

const MAX_REQUEST_BODY_BYTES = 4 * 1024;

class RequestBodyTooLargeError extends Error {}

/** The visitor's data is personal, so no answer may be kept by a cache. */
export function jsonResponse(
  body: Record<string, string>,
  status: number,
  headers: HeadersInit = {},
) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "no-store");
  return NextResponse.json(body, { status, headers: responseHeaders });
}

export function databaseErrorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error
    ? String(error.code)
    : "UNKNOWN";
}

async function readBody(request: Request) {
  const contentLength = request.headers.get("content-length");

  if (
    contentLength !== null &&
    /^\d+$/u.test(contentLength) &&
    Number(contentLength) > MAX_REQUEST_BODY_BYTES
  ) {
    throw new RequestBodyTooLargeError();
  }

  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("Missing request body");

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let body = "";
  let bytesRead = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      bytesRead += value.byteLength;
      if (bytesRead > MAX_REQUEST_BODY_BYTES) {
        await reader.cancel();
        throw new RequestBodyTooLargeError();
      }

      body += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }

  return body + decoder.decode();
}

type JsonObject = Record<string, unknown>;

/** Reads a small JSON object, or returns the response that refuses it. */
export async function readJsonObject(
  request: Request,
): Promise<{ payload: JsonObject } | { refusal: NextResponse }> {
  const contentType = request.headers
    .get("content-type")
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();

  if (contentType !== "application/json") {
    return {
      refusal: jsonResponse(
        { code: "UNSUPPORTED_MEDIA_TYPE", message: "نوع اطلاعات ارسال‌شده معتبر نیست." },
        415,
      ),
    };
  }

  try {
    const parsed: unknown = JSON.parse(await readBody(request));

    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new SyntaxError("Expected a JSON object");
    }

    return { payload: parsed as JsonObject };
  } catch (error) {
    return {
      refusal:
        error instanceof RequestBodyTooLargeError
          ? jsonResponse(
              { code: "REQUEST_TOO_LARGE", message: "حجم اطلاعات ارسال‌شده بیش از حد مجاز است." },
              413,
            )
          : invalidRequest(),
    };
  }
}

export function invalidRequest() {
  return jsonResponse(
    { code: "INVALID_REQUEST", message: "اطلاعات ارسال‌شده معتبر نیست." },
    400,
  );
}

export function rateLimited() {
  return jsonResponse(
    {
      code: "RATE_LIMITED",
      message: "تعداد تلاش‌ها زیاد بود. لطفاً ده دقیقه دیگر دوباره امتحان کنید.",
    },
    429,
    { "Retry-After": "600" },
  );
}
