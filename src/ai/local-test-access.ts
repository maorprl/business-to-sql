import "server-only";
import { localTestAuthority, localTestHost, localTestOrigin } from "./local-test-config.mjs";

export function allowsLocalTest(headers: Pick<Headers, "get">, mutation = false) {
  if (process.env.NODE_ENV !== "development" || process.env.OPENROUTER_LOCAL_TEST !== "1") return false;
  if (headers.get("host") !== localTestAuthority || headers.get("forwarded")) return false;
  const forwardedHost = headers.get("x-forwarded-host");
  const forwardedAddress = headers.get("x-forwarded-for");
  if (forwardedHost && forwardedHost !== localTestAuthority) return false;
  if (forwardedAddress && forwardedAddress !== localTestHost && forwardedAddress !== `::ffff:${localTestHost}`) return false;
  const origin = headers.get("origin");
  return mutation ? origin === localTestOrigin : origin === null || origin === localTestOrigin;
}
