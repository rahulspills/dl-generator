# Shared quota protection (optional)
The existing zero-cost setup continues working without a database. It enforces per-instance limits and upstream quotas. For cross-instance protection, connect a Redis REST database on a verified free plan (for example Upstash's free plan, subject to its current terms). Do not enable paid or pay-as-you-go features.

Set production environment variables in Vercel: UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN (never commit these). After verifying the connection, set DL_SHARED_QUOTA_REQUIRED=1 and redeploy.

Redis atomically reserves per-client minute/hour limits and per-provider global minute limits. Optional DL_GEMINI_CALLS_PER_DAY and DL_LLAMA_CALLS_PER_DAY configure daily fixed UTC windows (set from actual account quotas, not guesses). Counts are request attempts, not DLs. Limits persist across instances/redeployments and are namespaced; use DL_QUOTA_NAMESPACE to deliberately isolate different environments. Storage failures fail closed with a website-specific error, not a false provider quota message. No content or provider keys are sent to storage; client identifiers are hashed. The existing provider quota response remains authoritative for actual API account limits.

## Optional Cloudflare Workers AI (Intelligence 2.0)
This provider is disabled unless all three production environment variables are configured:
- `CLOUDFLARE_ACCOUNT_ID`: account ID (32 hexadecimal characters).
- `CLOUDFLARE_API_TOKEN`: Workers AI API token, server-only.
- `DL_CLOUDFLARE_FREE_PLAN=1`: explicitly confirm the Cloudflare account is on Workers **Free**, not Paid. Never enable on an account that allows paid overages.

Use Auto to allow fallback after Gemini and Groq. Models: `@cf/openai/gpt-oss-20b` first, then `@cf/google/gemma-4-26b-a4b-it` if needed. The free allowance is 10,000 neurons/day (provider quota, not requests). Cloudflare may reject further calls after quota is exhausted; the app does not activate billing. Existing request/time budgets apply, with a warm-instance default of eight Cloudflare requests per minute (configurable with DL_CLOUDFLARE_CALLS_PER_MINUTE). Provider limits remain authoritative. Cloudflare uses a compact prompt, punctuation-only near-length repair, targeted regeneration and at most three calls per generation when the previous response made progress, yielded near-length drafts or an untried backup remains. Setup: https://developers.cloudflare.com/workers-ai/get-started/rest-api/ .

### API Usage Tracker
Settings → API Usage Tracker records generation attempts returned in the site's API responses, including retries, fallback calls and API errors. It requires no additional provider requests or credentials. The browser keeps up to seven local calendar days of numeric summaries in separate local storage; the panel displays today. It cannot reconstruct earlier activity, count calls whose final site response never reaches the browser, or synchronize other devices. Token totals are provider-reported and may be incomplete. Gemini output includes reported thinking tokens; Cloudflare and Groq use their reported completion tokens. Groq remaining daily requests are shown only when its response includes both relevant rate-limit headers, with timestamp and model. Cloudflare neurons and Gemini quotas must be checked in the official dashboards; token totals are not converted into estimated quotas.
