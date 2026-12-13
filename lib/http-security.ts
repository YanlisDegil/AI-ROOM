export function isSameOriginMutation(request: Request) {
  const requestUrl = new URL(request.url);
  const origin = request.headers.get("origin");

  if (origin) {
    try {
      return new URL(origin).origin === requestUrl.origin;
    } catch {
      return false;
    }
  }

  // Modern browsers send Fetch Metadata even when Origin is omitted.
  // Reject cross-site and untrusted contexts; allow same-origin browser requests.
  const fetchSite = request.headers.get("sec-fetch-site");
  return fetchSite === "same-origin";
}
