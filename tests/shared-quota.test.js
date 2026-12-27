const {test}=require("node:test");
const assert=require("node:assert/strict");
const {reserveSharedQuota}=require("../shared-quota");
const vars=["UPSTASH_REDIS_REST_URL","UPSTASH_REDIS_REST_TOKEN","KV_REST_API_URL","KV_REST_API_TOKEN","DL_SHARED_QUOTA_REQUIRED","DL_QUOTA_NAMESPACE"];
function clean(){for(const key of vars)delete process.env[key];}
test("quota protection is optional without storage, but required or partial config fails closed",async()=>{
  clean();
  assert.deepEqual(await reserveSharedQuota("client:one",[[60,12]]),{allowed:true,retryAfter:0});
  process.env.DL_SHARED_QUOTA_REQUIRED="1";
  await assert.rejects(reserveSharedQuota("client:one",[[60,12]]),{code:"site_quota_unavailable"});
  clean();process.env.UPSTASH_REDIS_REST_URL="https://example.upstash.io";
  await assert.rejects(reserveSharedQuota("client:one",[[60,12]]),{code:"site_quota_unavailable"});
  clean();
});
test("shared reservation is atomic across windows, hashes identifiers, respects Retry-After and rejects malformed stores",async()=>{
  clean();process.env.UPSTASH_REDIS_REST_URL="https://example.upstash.io";process.env.UPSTASH_REDIS_REST_TOKEN="mock";
  let seen, result=[1,0];
  global.fetch=async(url,opts)=>{
    seen=JSON.parse(opts.body);
    assert.equal(url,"https://example.upstash.io");assert.equal(opts.headers.Authorization,"Bearer mock");
    return Response.json({result});
  };
  assert.deepEqual(await reserveSharedQuota("client:one",[[60,12],[3600,120]]),{allowed:true,retryAfter:0});
  assert.equal(seen[0],"EVAL");assert.match(seen[1],/redis.call\('TIME'\)/);assert.match(seen[1],/redis.call\('INCR'/);
  assert.doesNotMatch(seen[3],/client:one/);assert.deepEqual(seen.slice(4),["60","12","3600","120"]);
  result=[0,23];assert.deepEqual(await reserveSharedQuota("client:one",[[60,12]]),{allowed:false,retryAfter:23});
  result=null;await assert.rejects(reserveSharedQuota("client:one",[[60,12]]),{code:"site_quota_unavailable"});
  clean();
});
