import { error } from "@postfmly/logger"

import { match, P } from "ts-pattern"
import { isValiError, summarize } from "valibot"

/**
 * Show {@link https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API Fetch API} error message
 * @param response {@link https://developer.mozilla.org/en-US/docs/Web/API/Response Response} object
 * @param options {@link https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Error/Error#options ErrorOptions} object
 */
class FetchError extends Error {
  constructor(response: Response, options?: ErrorOptions) {
    super(`❌ Error: ${response.status} - ${response.statusText}`, options)

    this.name = "FetchError"

    Object.setPrototypeOf(this, FetchError.prototype)
  }
}

/**
 * Show custom error message
 * @param e The error object
 */
const handleError = (e: unknown): void => {
  match(e)
    .returnType<void>()
    .with(P.intersection(P.instanceOf(DOMException), { name: "TimeoutError" }), () => error("Request timed out"))
    .with(P.intersection(P.instanceOf(DOMException), { name: "AbortError" }), () => error("Request aborted"))
    .with(P.when(isValiError), (v) => error(summarize(v.issues)))
    .otherwise(() => error(e))
}

export { FetchError, handleError }
