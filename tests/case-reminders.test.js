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
