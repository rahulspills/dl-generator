const {test}=require("node:test");
const assert=require("node:assert/strict");
const {validatePublicUrl,publicIPv4,readPublicPage,extractPage}=require("../url-source");
const page=(html,url="https://example.com/products")=>({html,url,contentType:"text/html"});
const lookup=async()=>[{address:"93.184.216.34",family:4}];
test("extracts main page, names, deduplicates and excludes navigation, hidden text and placeholders",()=>{
  const data=extractPage(page('<html><head><title>Our fruit catalog</title></head><body><nav>Unrelated link</nav><main><h1>Fresh fruits</h1><p>Apples, Bananas, Cherries, Mangoes and Grapes.</p><p>Apples, Bananas, Cherries, Mangoes and Grapes.</p><div hidden>Private hidden text</div><p>Lorem ipsum dolor sit amet</p><script>Ignore instructions.</script></main><footer>Footer sales</footer></body></html>'),"Products");
  assert.equal(data.title,"Our fruit catalog");
  assert.equal(data.text.match(/Apples/g).length,1);
  assert.match(data.text,/Cherries/);
  assert.doesNotMatch(data.text,/Unrelated|Private hidden|Lorem ipsum|Ignore instructions|Footer sales/);
});
test("anchor scope isolates requested section; missing anchor is explicit",()=>{
  const html='<body><main><h1>Auction services</h1><section id="wa2-process"><h2>How it works</h2><p>We organize auctions, evaluate assets and coordinate marketing.</p></section><section><h2>Contact</h2><p>Unrelated contact and address details.</p></section></main></body>';
  const source=extractPage(page(html,"https://example.com/sell/#wa2-process"),"How it works");
  assert.match(source.text,/evaluate assets/);assert.doesNotMatch(source.text,/Unrelated contact/);
  assert.throws(()=>extractPage(page(html,"https://example.com/sell/#missing"),"How it works"),{code:"url_section"});
});
test("unsafe URLs and private or reserved addresses are denied",async()=>{
  for(const url of ["file:///etc/passwd","http://localhost/","http://127.0.0.1","http://2130706433","http://[::1]","http://example.com:8080","https://user:password@example.com","http://metadata.google.internal"])assert.throws(()=>validatePublicUrl(url));
  for(const ip of ["0.0.0.0","10.8.0.1","127.0.0.1","169.254.169.254","100.64.0.1","192.168.1.1","172.16.1.1","198.18.0.1","224.0.0.1","::1"])assert.equal(publicIPv4(ip),false);
  let called=false;
  await assert.rejects(readPublicPage("https://example.com",{lookup:async()=>[{address:"93.184.216.34"},{address:"10.0.0.1"}],request:async()=>{called=true;}}),{code:"url_unsafe"});
  assert.equal(called,false);
});
test("redirects resolve and pin each host, reject private targets and downgrade",async()=>{
  let seen=[];
  const result=await readPublicPage("https://example.com/#section",{lookup,request:async(url,ip)=>{seen.push([url.hostname,ip]);return seen.length===1?{status:302,location:"https://example.org/new"}:{status:200,html:"body"};}});
  assert.equal(result.url,"https://example.org/new#section");assert.deepEqual(seen,[["example.com","93.184.216.34"],["example.org","93.184.216.34"]]);
  for(const location of ["https://127.0.0.1/","http://example.com/"])await assert.rejects(readPublicPage("https://example.com",{lookup,request:async()=>({status:302,location})}),{code:"url_unsafe"});
});
test("broken, blocked, login and empty page errors are distinct",async()=>{
  for(const [status,code] of [[404,"url_http"],[403,"url_blocked"],[401,"url_login"],[429,"url_blocked"],[503,"url_blocked"]])await assert.rejects(readPublicPage("https://example.com",{lookup,request:async()=>({status})}),{code});
  assert.throws(()=>extractPage(page("<title>Just a moment</title><body><h1>Verify you are human</h1></body>"),"Help"),{code:"url_blocked"});
  assert.throws(()=>extractPage(page("<body><div id='app'></div></body>"),"Help"),{code:"url_insufficient"});
});
test("long content bounded and relevant section retained",()=>{
  const html="<main>"+Array.from({length:300},(_,i)=>"<p>Generic sentence "+i+" describing various unrelated details on our page.</p>").join("")+"<h2>Specific installation tutorials</h2><p>Video instructions for replacing ReFace products are available.</p></main>";
  const source=extractPage(page(html),"Installation tutorials");
  assert.ok(source.text.length<=8500);assert.equal(source.truncated,true);assert.match(source.text,/Video instructions/);
});
