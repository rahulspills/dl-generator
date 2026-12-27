const { test } = require("node:test");
const assert = require("node:assert/strict");
const { smartSplitOptions } = require("../smart-split.js");
const { convertTitleCase } = require("../title-case.js");

test("automatically converts and splits the sample at a natural phrase boundary", () => {
  const original = "We provide accessible training for members of our community today";
  const title = convertTitleCase(original);
  const [split] = smartSplitOptions(title);
  assert.equal(title.length, 65);
  assert.equal(split.first, "We Provide Accessible Training");
  assert.equal(split.second, "For Members Of Our Community Today");
  assert.equal(split.first.length,30);
  assert.equal(split.second.length,34);
  assert.equal(split.first+" "+split.second,title);
});
test("checks every possible boundary for each total length 60–65 and never exceeds box limits", () => {
  for (let total=60;total<=65;total++) {
    for (let a=1;a<total-1;a++) {
      const b=total-1-a;
      const title="X".repeat(a)+" "+"Y".repeat(b);
      const got=smartSplitOptions(title);
      assert.equal(got.length, a>=20 && a<=35 && b>=20 && b<=35 ? 1 : 0);
      for(const split of got) {
        assert.equal(split.first+" "+split.second,title);
        assert.ok(split.first.length>=20 && split.first.length<=35);
        assert.ok(split.second.length>=20 && split.second.length<=35);
      }
    }
  }
});
test("returns all valid options and prefers natural phrases over trailing minor words", () => {
  const text="We Offer Local Support And Care To Our Community Members Today";
  const options=smartSplitOptions(text);
  const expected=[];
  for(let i=0;i<text.length;i++) if(text[i]===" " && i>=20 && i<=35 && text.length-i-1>=20 && text.length-i-1<=35) expected.push(i);
  assert.deepEqual(options.map(o=>o.boundary).sort((a,b)=>a-b),expected);
  assert.ok(options.length>1);
  assert.equal(options[0].first,"We Offer Local Support And Care");
});
test("never truncates or splits words; rejects impossible and out-of-range results", () => {
  const line="Our Team Delivers Practical Workshops For Local Community Groups";
  assert.equal(line.length,64);
  assert.deepEqual(smartSplitOptions(line),[]);
  for(const input of ["", "x".repeat(59), "x".repeat(66), "x".repeat(63), "a".repeat(30)+"  "+"b".repeat(30)]) assert.deepEqual(smartSplitOptions(input),[]);
  const expands = "We "+ "ß".repeat(29) + " " + "x".repeat(32);
  assert.equal(expands.length,65);
  assert.equal(convertTitleCase(expands).length,66);
  assert.deepEqual(smartSplitOptions(convertTitleCase(expands)),[]);
});

test("manual splitter supports every boundary 45–70, without relaxing generated DLs",()=>{
  const {manualSplitOptions}=require("../smart-split.js");
  for(let total=44;total<=71;total++){
    for(let a=1;a<total-1;a++){
      const b=total-a-1;
      const text="A".repeat(a)+" "+"B".repeat(b);
      const valid=a>=20&&a<=35&&b>=20&&b<=35;
      const manual=manualSplitOptions(text);
      assert.equal(manual.length,valid&&total>=45&&total<=70?1:0);
      assert.equal(smartSplitOptions(text).length,valid&&total>=60&&total<=65?1:0);
      for(const s of manual)assert.equal(s.first+" "+s.second,text);
    }
  }
});

test("known compound boundaries are avoided and impossible natural splits are rejected in strict mode",()=>{
  const good="We offer iPhone support and AI training for local businesses.";
  const [split]=smartSplitOptions(convertTitleCase(good),good,true);
  assert.match(split.second,/Ai Training/);
  for(const line of ["We publish diabetes, insulin therapy, sexual health and hunting.","We provide iPhone support, AI training, workshops and more here."]){
    assert.ok(smartSplitOptions(convertTitleCase(line)).length);
    assert.deepEqual(smartSplitOptions(convertTitleCase(line),line,true),[]);
  }
});
