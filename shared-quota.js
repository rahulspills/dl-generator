// Optional atomic cross-instance quota protection using an existing Redis REST database.
// No dependency, no personal content, no API keys sent to Redis.
const { createHash } = require("node:crypto");
const script = `
local now = tonumber(redis.call('TIME')[1])
local keys = {}
for i=1,#ARGV,2 do
  local window = tonumber(ARGV[i])
  local limit = tonumber(ARGV[i+1])
  local bucket = KEYS[1] .. ':' .. window .. ':' .. math.floor(now/window)
  local remaining = window - (now % window)
  if tonumber(redis.call('GET',bucket) or '0') >= limit then
    return {0,remaining}
  end
  keys[#keys+1] = {bucket,remaining}
end
for _,entry in ipairs(keys) do
  local value = redis.call('INCR',entry[1])
  if value == 1 then redis.call('EXPIRE',entry[1],entry[2]+1) end
end
return {1,0}
`;
async function reserveSharedQuota(scope, windows) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url && !token && process.env.DL_SHARED_QUOTA_REQUIRED !== "1")
    return {allowed:true,retryAfter:0};
  try {
    const endpoint = new URL(url);
    if (endpoint.protocol !== "https:" || !endpoint.hostname.endsWith(".upstash.io") ||
        endpoint.username || endpoint.password || !token) throw new Error("Invalid configuration");
    const ns = process.env.DL_QUOTA_NAMESPACE || "dl-generator-v1";
    const key = ns + ":" + createHash("sha256").update(scope).digest("hex");
    const response = await fetch(endpoint.origin, {
      method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
      body:JSON.stringify(["EVAL",script,1,key,...windows.flat().map(String)]),
      signal:AbortSignal.timeout(2000)
    });
    if (!response.ok) throw new Error("Quota store HTTP failure");
    const data = await response.json();
    if (!Array.isArray(data.result) || ![0,1].includes(data.result[0]) ||
        !Number.isInteger(data.result[1]) || data.result[1]<0 ||
        (!data.result[0] && data.result[1]<1)) throw new Error("Invalid quota response");
    return {allowed:data.result[0]===1,retryAfter:data.result[1]};
  } catch {
    throw Object.assign(new Error("Shared quota protection unavailable"),{code:"site_quota_unavailable"});
  }
}
module.exports = {reserveSharedQuota};
