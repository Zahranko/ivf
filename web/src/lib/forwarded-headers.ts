// Headers that hand the visitor's IP to the .NET API.
//
// The API trusts X-Forwarded-For only when X-Proxy-Secret matches its
// ForwardedHeaders:ProxySecret; without that check any browser could claim
// another address (including the API's whitelisted office IP) and walk past
// its rate limits. Set the same value here as API_PROXY_SECRET. It is a
// server-side secret: never give it a NEXT_PUBLIC_ prefix.
//
// With no secret configured nothing is forwarded, and the API buckets these
// requests under this server's own IP.
export function forwardedHeaders(clientIp: string | undefined): Record<string, string> {
  const secret = process.env.API_PROXY_SECRET;
  return clientIp && secret ? { "X-Forwarded-For": clientIp, "X-Proxy-Secret": secret } : {};
}
