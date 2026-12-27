const {test}=require("node:test");
const assert=require("node:assert/strict");
const {findCaseReminders}=require("../case-reminders.js");
test("suggests correct brand and acronym casing without mutating displayed text",()=>{
  const text="Iphone, Ai And Chatgpt";
  const hints=findCaseReminders(text);
  assert.deepEqual(hints.map(h=>[h.actual,h.expected]),[["Iphone","iPhone"],["Ai","AI"],["Chatgpt","ChatGPT"]]);
  assert.ok(hints.every(h=>text.slice(h.start,h.end)===h.actual));
});
test("learns distinctive spellings and acronyms from source and original",()=>{
  const hints=findCaseReminders("Shopclues And Isro With Xyz","ShopClues and ISRO with XYZ","Explore ShopClues updates");
  assert.deepEqual(hints.map(h=>h.expected),["ShopClues","ISRO","XYZ"]);
});
test("correct casing, ordinary words, substrings and uppercase prose do not create warnings",()=>{
  assert.deepEqual(findCaseReminders("AI iPhone Chair Said Who Led Today","AI iPhone Chair Said Who Led Today","WE CAN HELP TODAY"),[]);
  assert.deepEqual(findCaseReminders("Work Today","work today","WORK TODAY"),[]);
});

const {protectVerifiedCase, validPersonalCase, cleanPersonalCases}=require("../case-reminders");
test("verifies canonical AI and iPhone only when spelling evidence agrees",()=>{
  const title="We Offer Iphone Support And Ai";
  const p=protectVerifiedCase(title,"We offer iPhone support and AI","Our iPhone services use AI.");
  assert.equal(p.text,"We Offer iPhone Support And AI");
  assert.equal(p.text.length,title.length);
  assert.deepEqual(p.changes.map(c=>c.expected),["iPhone","AI"]);
  assert.equal(protectVerifiedCase(title,"We offer iphone support and ai","").text,title);
});
test("unknown, ambiguous, conflicting, and substring terms remain unchanged",()=>{
  const title="Who Uses Us With Ai And Shopclues";
  const p=protectVerifiedCase(title,"WHO uses US with AI and ShopClues","AI and Ai; ShopClues");
  assert.equal(p.text,title);
  assert.ok(findCaseReminders(p.text,"WHO uses US with AI and ShopClues","AI and Ai; ShopClues").some(h=>h.expected==="ShopClues"));
  assert.equal(protectVerifiedCase("Chair With Ai-powered Tech","chair with AI-powered tech","").text,"Chair With AI-powered Tech");
});
test("personal dictionary requires deliberate valid entries and applies exact whole tokens only",()=>{
  assert.equal(validPersonalCase("WHO"),false);
  assert.equal(validPersonalCase("two words"),false);
  assert.equal(validPersonalCase("ShopClues"),true);
  assert.deepEqual(cleanPersonalCases(["ShopClues","ShopCLUES","WHO",42]),["ShopCLUES"]);
  const title="Shopclues And Shopcluesplus";
  const r=protectVerifiedCase(title,"shopclues and shopcluesplus","",["ShopClues"]);
  assert.equal(r.text,"ShopClues And Shopcluesplus");
  assert.equal(r.text.length,title.length);
  assert.equal(protectVerifiedCase(title,"ShopClues","",["ShopClues"],false).text,title);
});
test("known original and source disagreements remain review-only and no case expansion",()=>{
  assert.equal(protectVerifiedCase("Ai And Iphone","AI and iPhone","Ai and IPHONE").text,"Ai And Iphone");
  const title="Ai Ai";
  assert.equal(protectVerifiedCase(title,"AI Ai","AI").text,title);
  assert.equal(protectVerifiedCase("Straße","Straße","",["STRASSE"]).text,"Straße");
});
