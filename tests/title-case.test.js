const { test } = require("node:test");
const assert = require("node:assert/strict");
const { convertTitleCase } = require("../title-case.js");

test("matches the user's reference conversion across a multi-paragraph passage", () => {
  const input = `a story about an apple and the moon
the future of AI and NASA in the USA
a an the for of in on at to and or but with
this is a test of the title case converter

the rise of AI: a new era begins
the rise of AI. a new era begins
the rise of AI? an important question
the rise of AI! the world is changing

a well-known AI-powered text-to-speech system
state-of-the-art technology and an end-to-end solution
one-of-a-kind experience in the real world
a 2-in-1 device with 5G and 4K support

apple's iPhone, McDonald’s, YouTube, GitHub and OpenAI
NASA, ISRO, ChatGPT, HTML, CSS and JavaScript
visit google.com and example.co.uk

(a) [an] {the} "a" 'an' “the”
hello/the hello-a hello_an hello.the
the café serves a résumé-writing student
Hello   world    and   the   universe`;
  const expected = `A Story About an Apple And the Moon
the Future Of Ai And Nasa In the Usa
a an the For Of In On At To And Or But With
This Is a Test Of the Title Case Converter

the Rise Of Ai: a New Era Begins
the Rise Of Ai. a New Era Begins
the Rise Of Ai? an Important Question
the Rise Of Ai! the World Is Changing

a Well-Known Ai-Powered Text-To-Speech System
State-Of-The-Art Technology And an End-To-End Solution
One-Of-A-Kind Experience In the Real World
a 2-In-1 Device With 5g And 4k Support

Apple's Iphone, Mcdonald’s, Youtube, Github And Openai
Nasa, Isro, Chatgpt, Html, Css And Javascript
Visit Google.com And Example.co.uk

(A) [An] {The} "A" 'An' “The”
Hello/the Hello-A Hello_an Hello.the
the Café Serves a Résumé-Writing Student
Hello   World    And   the   Universe`;
  assert.equal(convertTitleCase(input), expected);
  assert.equal(convertTitleCase(expected), expected);
});

test("matches the four unambiguous punctuation boundary samples", () => {
  for (const [input, expected] of [
    ["hello: a world", "Hello: a World"],
    ["hello / a world", "Hello / A World"],
    ["hello a-world", "Hello A-World"],
    ["hello-world-a", "Hello-World-A"],
  ]) assert.equal(convertTitleCase(input), expected);
});

test("capitalizes every hyphenated segment, including minor words and Unicode hyphens", () => {
  const samples = [
    ["crop-top mini-coper ready-made", "Crop-Top Mini-Coper Ready-Made"],
    ["state-of-the-art one-of-a-kind end-to-end", "State-Of-The-Art One-Of-A-Kind End-To-End"],
    ["a ready-made top and the crop-top", "A Ready-Made Top And the Crop-Top"],
    ["crop‐top mini‑coper ready‑made", "Crop‐Top Mini‑Coper Ready‑Made"],
    ["a‑the‑an 2-in-1", "A‑The‑An 2-In-1"],
  ];
  for (const [input, expected] of samples) {
    assert.equal(convertTitleCase(input), expected);
    assert.equal(convertTitleCase(expected), expected);
    assert.equal(convertTitleCase(input).length, input.length);
  }
  assert.equal(convertTitleCase("a ready-made top and the crop-top", false), "A Ready-Made Top And The Crop-Top");
  const input = "AI-powered iPhone-ready state-of-the-art";
  const { protectVerifiedCase } = require("../case-reminders.js");
  assert.equal(protectVerifiedCase(convertTitleCase(input), input).text, "AI-Powered iPhone-Ready State-Of-The-Art");
});

test("reference uses whole-input boundaries and preserves surrounding whitespace", () => {
  assert.equal(convertTitleCase("a story about the"), "A Story About The");
  assert.equal(convertTitleCase(" a story about the "), " a Story About the ");
  assert.equal(convertTitleCase(" the book and an "), " the Book And an ");
  assert.equal(convertTitleCase("hello\n\tthe  world\n"), "Hello\n\tthe  World\n");
});

test("minor word toggle capitalizes all minor words while retaining other rules", () => {
  assert.equal(convertTitleCase("hello a story of the USA and an AI-powered tool", false), "Hello A Story Of The Usa And An Ai-Powered Tool");
  assert.equal(convertTitleCase("hello a story of the USA and an AI-powered tool"), "Hello a Story Of the Usa And an Ai-Powered Tool");
});

test("handles empty text, punctuation, emoji, numbers and Latin accents without trimming", () => {
  for (const input of ["", "  \n\t", "!?!", "😀", "—"]) assert.equal(convertTitleCase(input), input);
  assert.equal(convertTitleCase("123abc abc123 3D 5G 4K 2-in-1 COVID-19 2026AI café école naïve résumé über straße İstanbul"), "123abc Abc123 3d 5g 4k 2-In-1 Covid-19 2026ai Café École Naïve Résumé Über Straße İStanbul");
});

test("studio controls operate locally and leave generator data untouched", async () => {
  const fs = require("node:fs");
  const vm = require("node:vm");
  const html = fs.readFileSync(require.resolve("../index.html"), "utf8");
  const nodes = {};
  for (const [, id] of html.matchAll(/id="([^"]+)"/g)) {
    nodes[id] = {
      value: "", checked: false, disabled: false, textContent: "", open: false,
      events: {}, focus() { this.focused = true; }, select() {},
      addEventListener(event, fn) { this.events[event] = fn; },
      async fire(event) { await this.events[event]?.(); },
      showModal() { this.open = true; },
      close() { this.open = false; this.events.close?.(); }
    };
  }
  const n = nodes;
  n.titleCaseInput.value = "the quick brown fox jumps over a lazy dog";
  n.titleCaseMinor.checked = true;
  n.contentInput.value = "Existing source text";
  n.modelMode.value = "groq";
  let clipboard = "";
  const context = vm.createContext({
    document: { getElementById: id => n[id], execCommand: () => false },
    navigator: { clipboard: { writeText: async text => { clipboard = text; } } },
    ...require("../case-reminders.js"), personalCaseTerms:["ShopClues"],
    fetch: () => assert.fail("Studio must not call an API"),
  });
  vm.runInContext(fs.readFileSync(require.resolve("../title-case.js"), "utf8"), context);
  await n.titleCaseOpen.fire("click");
  assert.equal(n.titleCaseDialog.open, true);
  n.titleCaseInput.value = "hello / a world\nAI and the NASA";
  await n.titleCaseInput.fire("input");
  assert.equal(n.titleCaseCount.textContent, "31 characters");
  await n.titleCaseConvert.fire("click");
  assert.equal(n.titleCaseInput.value, "Hello / A World\nAi And the Nasa");
  await n.titleCaseCopy.fire("click");
  assert.equal(clipboard, n.titleCaseInput.value);
  assert.equal(n.titleCaseStatus.textContent, "Copied");
  n.titleCaseMinor.checked = false;
  await n.titleCaseMinor.fire("change");
  await n.titleCaseConvert.fire("click");
  assert.equal(n.titleCaseInput.value, "Hello / A World\nAi And The Nasa");
  // Switching from reference mode to smart mode restores the original input.
  n.titleCaseSmart.checked = true;
  await n.titleCaseSmart.fire("change");
  await n.titleCaseConvert.fire("click");
  assert.equal(n.titleCaseInput.value,"Hello / A World\nAI And The NASA");
  assert.equal(n.titleCaseProtected.textContent,"Protected: AI · NASA");
  n.titleCaseInput.value="AI and iPhone with ChatGPT, ShopClues and XYZ";
  await n.titleCaseInput.fire("input");
  await n.titleCaseConvert.fire("click");
  assert.equal(n.titleCaseInput.value,"AI And iPhone With ChatGPT, ShopClues And Xyz");
  assert.equal(n.titleCaseProtected.textContent,"Protected: AI · iPhone · ChatGPT · ShopClues");
  assert.equal(n.titleCaseReview.textContent,"Review: XYZ");
  await n.titleCaseCopy.fire("click");
  assert.equal(clipboard,n.titleCaseInput.value);
  assert.equal(n.titleCaseReview.hidden,false);
  n.titleCaseSmart.checked=false;
  await n.titleCaseConvert.fire("click");
  assert.equal(n.titleCaseInput.value,"Ai And Iphone With Chatgpt, Shopclues And Xyz");
  assert.equal(n.titleCaseReview.hidden,true);
  await n.titleCaseClear.fire("click");
  assert.equal(n.titleCaseCount.textContent, "0 characters");
  assert.equal(n.titleCaseCopy.disabled, true);
  assert.equal(n.titleCaseConvert.disabled, true);
  await n.titleCaseClose.fire("click");
  assert.equal(n.titleCaseDialog.open, false);
  assert.equal(n.titleCaseOpen.focused, true);
  assert.equal(n.contentInput.value, "Existing source text");
  assert.equal(n.modelMode.value, "groq");
});
