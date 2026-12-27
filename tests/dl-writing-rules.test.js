const {test}=require("node:test");
const assert=require("node:assert/strict");
const {repeatedDLWord,removeCommaBeforeAnd,writingRuleError,listingRuleError,normalizeSourceReview}=require("../dl-writing-rules");
const fruits="Rahul Fruits\nApples, Bananas, Cherries, Mangoes, Grapes, Oranges, Guava, Pomegranate, Dragon Fruit, Kiwi, Strawberry, Custard Apple, Sapota, Papaya, Pineapple, Watermelon.";
const people="Our team members include Rahul, Ramesh, Suresh, Mahesh, Kiran, Sravani";
test("strict repeated word rule checks function words, capitalization, punctuation and hyphen components",()=>{
  for(const [line,word] of [["We offer apples and mangoes and more","and"],["Our Apple, apple.","apple"],["We support end-to-end service","end"],["We serve café CAFÉ","café"],["We offer the guide for the team","the"],["We support API-powered API tools","api"]]){
    assert.equal(repeatedDLWord(line),word);
    assert.match(writingRuleError(line),/Avoid repeated words/);
  }
  assert.equal(writingRuleError("We supply a variety of fruits like apples, mangoes and more."),"");
  assert.equal(repeatedDLWord("We support iPhone, Android and AI tools"),"");
});
test("comma cleanup removes only the comma directly before and, with case and spacing support",()=>{
  assert.equal(removeCommaBeforeAnd("We pair on-device AI, cloud compute, and third-party extensions."),"We pair on-device AI, cloud compute and third-party extensions.");
  assert.equal(removeCommaBeforeAnd("Apples, Bananas,AND Mangoes"),"Apples, Bananas AND Mangoes");
  assert.equal(removeCommaBeforeAnd("We stock apples, android phones and more."),"We stock apples, android phones and more.");
  assert.match(writingRuleError("We offer apples, bananas, and more."),/Remove the comma/);
});
test("clear large listings choose two or three examples with a context-appropriate ending",()=>{
  assert.equal(listingRuleError("We supply a variety of fruits like apples, mangoes and more.",fruits),"");
  assert.match(listingRuleError("We stock fruits like apples, bananas, cherries and mangoes.",fruits),/two or three/);
  assert.match(listingRuleError("We stock fresh apples and mangoes for our community customers.",fruits),/End the representative list/);
  assert.equal(listingRuleError("Our team includes dedicated members Rahul, Ramesh and others.",people),"");
  assert.match(listingRuleError("Our team includes dedicated members Rahul, Ramesh and more.",people),/For people/);
  assert.match(listingRuleError("We stock produce such as apples, bananas and more.","Apples, Bananas"),/Do not imply/);
  assert.equal(listingRuleError("We offer detailed descriptions of dragon fruit for customers.",fruits),"");
});
test("review categories are allowlisted; missing or malformed data is never mistaken for NONE",()=>{
  assert.deepEqual(normalizeSourceReview(["sexual","hunting","medical","treatment","medical"]),["medical","treatment","sexual","hunting"]);
  assert.deepEqual(normalizeSourceReview([]),[]);
  for(const value of [null,undefined,"medical",["unknown"],["medical","<script>"]])assert.equal(normalizeSourceReview(value),null);
});

test("rejects padded list endings even when source is mixed prose",()=>{
  for(const ending of ["and more here.","and others today.","and more as well.","and others now."])
    assert.match(writingRuleError("We provide iPhone support, AI training, workshops "+ending),/filler/);
  assert.equal(writingRuleError("We provide iPhone support, AI training, workshops and more."),"");
  const mixed="Our store offers apples, bananas, cherries, mangoes and grapes. We are open daily.";
  assert.match(listingRuleError("We stock a selection of apples, bananas, cherries and mangoes.",mixed),/two or three/);
  assert.equal(listingRuleError("We stock a selection of apples, bananas and more.",mixed),"");
});
test("local catalog repair is limited to labelled lists, never general prose or invented items",()=>{
  const {catalogRecovery}=require("../dl-writing-rules");
  const c=catalogRecovery(fruits);
  assert.ok(c.length>0);
  assert.ok(c.every(x=>x.length>=60&&x.length<=65&&/and more\.$/.test(x)&&!listingRuleError(x,fruits)&&!writingRuleError(x)));
  assert.deepEqual(catalogRecovery("Our website has a lot of information about fruits, people, places and animals."),[]);
  assert.deepEqual(catalogRecovery("Fruits\nApples, Bananas, Cherries"),[]);
  assert.deepEqual(catalogRecovery("Fruits\nApples, Bananas, Cherries, <script>"),[]);
});

test("clearly non-person list endings are normalized without extra AI calls",()=>{
  const {normalizeListEnding,writingRuleError}=require("../dl-writing-rules");
  const original="We provide ReFace tutorials for F-Series DashSkinz and others.";
  const result=normalizeListEnding(original);
  assert.equal(result,"We provide ReFace tutorials for F-Series DashSkinz and more.");
  assert.equal(result.length,60);
  assert.equal(writingRuleError(result),"");
  assert.match(writingRuleError(original),/and more/);
  assert.equal(normalizeListEnding("Our team includes Rahul, Suresh and others."),"Our team includes Rahul, Suresh and others.");
});
test("accuracy guard rejects unsupported or negated claims, permits explicitly supported facts",()=>{
  const {sourceAccuracyError}=require("../dl-writing-rules");
  const line="We offer free delivery for selected products across our region.";
  assert.match(sourceAccuracyError(line,"We sell selected products."),/free shipping/);
  assert.match(sourceAccuracyError(line,"We do not offer free delivery."),/negated/);
  assert.equal(sourceAccuracyError(line,"Free delivery is available for selected products."),"");
  assert.match(sourceAccuracyError("We provide Hypervolt guides.","HyperVolt guides"),/HyperVolt/);
  assert.equal(sourceAccuracyError("We provide HyperVolt guides.","HyperVolt guides"),"");
});
