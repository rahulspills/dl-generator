/* DL Breakroom — original local activities. No generation API, keys or dependencies. */
(function () {
  "use strict";
  const titles={target:"Target Rush",pattern:"Pattern Vault",number:"Number Dash",word:"Word Cipher",typing:"Type Sprint",quiz:"Quiz Rush",mystery:"Mystery Files",world:"World Trail",space:"Space Window",scores:"High Scores"};
  const playable=Object.keys(titles).filter(k=>k!=="scores");
  const trivia=[
    ["Which planet has the strongest surface gravity among the eight planets?","Jupiter","Mars","Earth","Venus","Jupiter is the most massive planet."],
    ["What is the chemical symbol for gold?","Au","Ag","Gd","Go","The symbol comes from the Latin aurum."],
    ["Which organ produces insulin?","Pancreas","Liver","Kidney","Heart","Insulin helps regulate blood glucose."],
    ["What is the largest ocean?","Pacific","Atlantic","Indian","Arctic","It covers more area than any other ocean."],
    ["How many sides does a dodecagon have?","12","10","14","16","Dodeca means twelve."],
    ["What type of animal is an axolotl?","Amphibian","Fish","Reptile","Mammal","It is a type of salamander."],
    ["What is the smallest unit of a chemical element?","Atom","Cell","Molecule","Tissue","An atom retains the identity of an element."],
    ["What is the main gas in Earth's atmosphere?","Nitrogen","Oxygen","Carbon dioxide","Hydrogen","Nitrogen makes up about 78%."],
    ["Which metal is liquid at ordinary room temperature?","Mercury","Iron","Aluminium","Copper","Mercury melts below room temperature."],
    ["Which instrument measures atmospheric pressure?","Barometer","Thermometer","Hygrometer","Anemometer","A barometer measures pressure."],
    ["Which part of a plant makes most of its food?","Leaves","Roots","Flowers","Stem","Leaves carry out photosynthesis."],
    ["What is the largest living land animal?","African elephant","Giraffe","Hippopotamus","White rhinoceros","The African bush elephant is the largest land animal."],
    ["Which number is prime?","29","21","27","33","29 has only two positive divisors."],
    ["What is a group of stars forming a recognizable pattern called?","Constellation","Comet","Galaxy","Asteroid","Constellations are regions of the sky associated with star patterns."],
    ["Which energy source uses moving air?","Wind","Geothermal","Tidal","Solar","Wind turbines convert moving air into electricity."],
    ["Which part of the eye controls how much light enters?","Iris","Retina","Cornea","Optic nerve","The iris changes the size of the pupil."],
    ["How many bits make one byte in modern computing?","8","4","16","32","A byte commonly consists of eight bits."],
    ["Which is the hardest naturally occurring mineral on the Mohs scale?","Diamond","Quartz","Topaz","Corundum","Diamond has a Mohs hardness of 10."]
  ];
  const world=[
    ["Which country contains the city of Kyoto?","Japan","China","South Korea","Thailand","Kyoto was formerly Japan's imperial capital."],
    ["Which sea separates much of Europe from Africa?","Mediterranean","Baltic","Caspian","Caribbean","The Mediterranean connects to the Atlantic through Gibraltar."],
    ["Which country has the capital city Wellington?","New Zealand","Australia","Canada","Ireland","Wellington sits on the North Island."],
    ["Which continent is the Atacama Desert in?","South America","Africa","Asia","Australia","The Atacama is largely in northern Chile."],
    ["Where is the ancient site of Petra?","Jordan","Egypt","Greece","Turkey","Petra was a major Nabataean city."],
    ["Which city lies on two continents?","Istanbul","Madrid","Bangkok","Lisbon","The Bosporus separates its European and Asian sides."],
    ["Which country contains the island of Tasmania?","Australia","Indonesia","New Zealand","Japan","Tasmania is an Australian state."],
    ["Which river runs through Paris?","Seine","Rhine","Thames","Danube","The Seine passes through central Paris."],
    ["Where are the pyramids of Giza?","Egypt","Mexico","Sudan","Iraq","Giza lies near Cairo."],
    ["Which country is home to the Salar de Uyuni salt flat?","Bolivia","Argentina","Peru","Brazil","It is located in the Andes."],
    ["Which Indian state is home to the city of Hyderabad?","Telangana","Kerala","Rajasthan","Punjab","Hyderabad is Telangana's capital."],
    ["Which country is famous for the fjord landscape around Geiranger?","Norway","Denmark","Finland","Belgium","Geirangerfjord is in western Norway."],
    ["Which continent contains the Great Rift Valley's East African section?","Africa","Europe","Asia","South America","It stretches across eastern Africa."],
    ["Where is the city of Vancouver?","Canada","United States","Australia","United Kingdom","Vancouver is in British Columbia."]
  ];
  const mystery=[
    ["A clock chimes once at 1, twice at 2, and so on. How many chimes occur from 1 through 4?","10","8","12","16","Add 1 + 2 + 3 + 4."],
    ["Three boxes hold red, blue and green balls. Every label is wrong. The box labelled Red contains Blue. What is in the box labelled Green?","Red","Blue","Green","Cannot tell","Green cannot contain green or blue, so it must contain red."],
    ["A drawer has 5 black socks and 5 white socks. In darkness, how many must you take to guarantee a matching pair?","3","2","5","6","With two colours, three socks guarantee a match."],
    ["Two runners are ahead of Riya and two are behind her. What is the smallest possible number of runners?","5","4","6","3","Two + Riya + two = five."],
    ["A plant doubles its leaf count daily. On day 10 it has 512 leaves. How many did it have on day 9?","256","128","511","1024","Reverse one doubling by dividing by two."],
    ["You have 3 identical keys and one opens a lock. At most how many failed attempts identify the correct key without trying it?","2","1","3","0","After two failures the remaining key must be correct."],
    ["A code uses A=1, B=2 and so on. What is the total of C + A + T?","24","22","25","23","3 + 1 + 20 = 24."],
    ["A round table seats four. Each person shakes every other person's hand once. How many handshakes?","6","4","8","12","There are six unique pairs."],
    ["A book has 100 numbered pages. How many page numbers end in 7?","10","9","11","7","The numbers are 7, 17, up to 97."],
    ["Two containers hold 6 and 4 litres. With both full, how many litres are there altogether?","10","8","12","24","Add the two capacities."]
  ];
  const words=[["PLANET","World in orbit"],["FOREST","Land covered with trees"],["CAMERA","Captures images"],["PUZZLE","Challenge to solve"],["GALAXY","Huge collection of stars"],["BRIDGE","Crosses an obstacle"],["SUNSET","Evening sky event"],["JUNGLE","Dense tropical vegetation"],["ROCKET","Space launch vehicle"],["OCEAN","Vast saltwater body"],["PIXEL","Small image unit"],["ENERGY","Capacity to do work"],["ISLAND","Land surrounded by water"],["ORBIT","Path around a body"],["NEBULA","Cloud of interstellar material"],["QUARTZ","Common mineral"],["RHYTHM","Pattern of beats"],["MIRROR","Reflects light"],["GARDEN","Place for plants"],["VIOLET","A colour and flower"]];
  const phrases=[
    "A quiet morning brings fresh ideas and a chance to begin again.",
    "Tiny steps can turn a complicated task into something manageable.",
    "The night sky is full of stars far beyond our everyday world.",
    "A thoughtful pause makes the next decision a little clearer.",
    "Follow the rhythm of the words rather than rushing every letter.",
    "Curiosity opens doors that we might otherwise walk straight past.",
    "A good solution balances simplicity, accuracy, and useful detail.",
    "Every bright idea starts somewhere, often with a small question.",
    "The world is filled with remarkable patterns waiting to be noticed."
  ];
  const facts=[
    ["A day on Venus","Venus takes about 243 Earth days to rotate once, longer than its roughly 225-day orbit around the Sun.","♀"],
    ["The giant rings","Saturn's rings contain countless pieces of ice and rock. Individual pieces vary greatly in size.","◉"],
    ["A stellar nursery","Nebulae are clouds of gas and dust. Some are places where new stars form.","✷"],
    ["A long-distance signal","Light from the Sun takes about eight minutes to reach Earth.","☀"],
    ["The red planet","Mars has a reddish appearance largely because of iron oxide in its surface material.","●"],
    ["Ancient light","Looking at distant stars means seeing light that began travelling toward Earth long ago.","✦"],
    ["The Moon's footprints","Without weather like Earth's, tracks on the Moon can remain for very long periods.","☾"],
    ["A galactic home","Our solar system is part of the Milky Way galaxy, a barred spiral galaxy.","✧"]
  ];

  function shuffle(items, random=Math.random) {
    const arr=[...items];
    for(let i=arr.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}
    return arr;
  }
  function mathQuestion(random=Math.random){
    const a=2+Math.floor(random()*17), b=2+Math.floor(random()*10), op=["+","−","×"][Math.floor(random()*3)];
    const n=op==="+"?a+b:op==="−"?a-b:a*b;
    const offsets=shuffle([-5,-3,-2,-1,1,2,3,5,7],random).slice(0,3);
    return {prompt:a+" "+op+" "+b+" = ?",answer:String(n),choices:shuffle([String(n),...offsets.map(x=>String(n+x))],random),explanation:"The answer is "+n+"."};
  }
  function question(row){return {prompt:row[0],answer:row[1],choices:shuffle(row.slice(1,5)),explanation:row[5]};}
  function scramble(word, random=Math.random){
    for(let i=0;i<12;i++){const out=shuffle([...word],random).join("");if(out!==word)return out;}
    return word.slice(1)+word[0];
  }
  function typingResult(typed, expected, elapsedMs){
    const n=typed.length;
    let correct=0;
    for(let i=0;i<n;i++)if(typed[i]===expected[i])correct++;
    return {accuracy:n?Math.round(correct/n*100):0,wpm:Math.round(correct/5/(Math.max(1000,elapsedMs)/60000))};
  }
  const QUIZ_URL="https://opentdb.com/api.php?amount=15&category=17&type=multiple&encode=url3986";
  const NASA_URL="https://images-api.nasa.gov/search?q=nebula&media_type=image&page_size=20";
  function decodeText(value){try{return decodeURIComponent(String(value));}catch{return "";}}
  function parseTrivia(data){
    if(data?.response_code!==0||!Array.isArray(data.results))return [];
    return data.results.slice(0,15).flatMap(item=>{
      const prompt=decodeText(item.question),answer=decodeText(item.correct_answer);
      const wrong=Array.isArray(item.incorrect_answers)?item.incorrect_answers.map(decodeText):[];
      if(!prompt||prompt.length>400||!answer||wrong.length!==3||wrong.some(v=>!v||v.length>180)||answer.length>180||new Set([answer,...wrong]).size!==4)return [];
      return [{prompt,answer,choices:shuffle([answer,...wrong]),explanation:"Answer: "+answer+"."}];
    });
  }
  function parseNASA(data){
    if(!Array.isArray(data?.collection?.items))return [];
    return data.collection.items.slice(0,20).flatMap(item=>{
      const m=item.data?.[0], image=item.links?.find(l=>l.rel==="preview"&&typeof l.href==="string")?.href;
      try{
        const url=new URL(image);
        if(url.protocol!=="https:"||!(url.hostname==="nasa.gov"||url.hostname.endsWith(".nasa.gov"))||!m?.title||!m?.nasa_id)return [];
        return [{title:String(m.title).slice(0,150),description:String(m.description||"NASA image library photograph.").replace(/<[^>]*>/g," ").slice(0,400),image:url.href,id:String(m.nasa_id).slice(0,128)}];
      }catch{return [];}
    });
  }
  // Pure helpers are also tested with Node; no DOM or network required to import.
  if(typeof module!=="undefined"&&module.exports)module.exports={shuffle,mathQuestion,scramble,typingResult,parseTrivia,parseNASA};
  if(typeof document==="undefined")return;
  const $=id=>document.getElementById(id);
  const root=$("breakroomRoot"),home=$("breakroomHome"),dialog=$("breakroomDialog"),expanded=$("breakroomExpandedContent");
  if(!root||!dialog)return;
  const menu=$("breakMenu"),stage=$("breakStage"),activity=$("breakActivity"),feedback=$("breakFeedback"),title=$("breakActivityTitle");
  const notice=$("breakNotice"),muteBtn=$("breakroomMute"),expandBtn=$("breakExpand");
  const scoresKey="dlBreakroomScoresV1",muteKey="dlBreakroomMutedV1",triviaCacheKey="dlBreakroomTriviaV1",nasaCacheKey="dlBreakroomNasaV1";
  function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
  function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
  let muted=read(muteKey,false)===true;
  const scores=read(scoresKey,{});
  const records=scores&&typeof scores==="object"&&!Array.isArray(scores)?scores:{};
  const sessions=new Map();
  let mode=null,ticker=null,lastTick=0,request=null,apiEpoch=0,breakEnded=false,returningToWork=false;
  function elt(tag,text,cls){
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  }
  function action(text,fn,cls="br-action"){
    const el=elt("button",text,cls);el.type="button";el.addEventListener("click",fn);return el;
  }
  function field(placeholder){
    const e=elt("input",undefined,"br-input");e.type="text";e.placeholder=placeholder;e.setAttribute("aria-label",placeholder);e.autocomplete="off";e.spellcheck=false;return e;
  }
  function setFeedback(message=""){feedback.textContent=message;}
  function best(key,score){if(Number.isFinite(score)&&score>Number(records[key]||0)){records[key]=score;write(scoresKey,records);}}
  function active(){return sessions.get(mode);}
  function stopTicker(){if(ticker!==null)clearInterval(ticker);ticker=null;}
  function abortRequest(){apiEpoch++;if(request){request.abort();request=null;}}
  function pauseActive(){
    const s=active();if(s&&!s.finished&&(mode==="target"||mode==="typing"||mode==="pattern"||mode==="number"||mode==="word"||mode==="quiz"||mode==="mystery"||mode==="world"))s.paused=true;
    stopTicker();
  }
  function elapsedLabel(ms){return Math.max(0,Math.ceil(ms/1000))+"s";}
  function getRecord(key){return Number.isFinite(Number(records[key]))?Number(records[key]):0;}
  function metrics(...items){const row=elt("div",undefined,"br-metrics");for(const [label,value] of items){const box=elt("div",undefined,"br-metric");box.append(elt("small",label),elt("strong",String(value)));row.appendChild(box);}return row;}
  function makeSession(key){
    switch(key){
      case "target": return {score:0,remaining:30000,target:Math.floor(Math.random()*16),paused:true,finished:false};
      case "typing": return {remaining:30000,phrase:shuffle(phrases)[0],typed:"",paused:true,finished:false};
      case "pattern": return {sequence:[1+Math.floor(Math.random()*6),1+Math.floor(Math.random()*6)],at:0,score:0,peek:true,paused:false,finished:false};
      case "word": return {deck:shuffle(words).slice(0,8),index:0,score:0,paused:false,finished:false,answer:null};
      case "number": return {deck:Array.from({length:10},()=>mathQuestion()),index:0,score:0,paused:false,finished:false,answer:null};
      case "quiz": return {deck:shuffle(trivia).slice(0,10).map(question),index:0,score:0,paused:false,finished:false,answer:null,source:"Local quiz"};
      case "world": return {deck:shuffle(world).slice(0,8).map(question),index:0,score:0,paused:false,finished:false,answer:null};
      case "mystery": return {deck:shuffle(mystery).slice(0,6).map(question),index:0,score:0,paused:false,finished:false,answer:null};
      case "space": return {deck:shuffle(facts),index:0,photos:[],photoIndex:0,live:false};
      default:return {};
    }
  }
  function openMode(key){
    if(!titles[key])return;
    abortRequest();pauseActive();
    mode=key;
    if(!sessions.has(key))sessions.set(key,makeSession(key));
    stage.hidden=false;menu.hidden=true;title.textContent=titles[key];
    setFeedback();render();
  }
  function goHome(){abortRequest();pauseActive();mode=null;stage.hidden=true;menu.hidden=false;activity.innerHTML="";setFeedback();}
  function returnToWork(){goHome();if(dialog.open){returningToWork=true;dialog.close();}else $("contentInput")?.focus();}
  function resetRound(){
    if(!mode)return;
    abortRequest();stopTicker();
    sessions.set(mode,makeSession(mode));setFeedback();render();
  }
  function updateMute(){if($("settingsMute"))$("settingsMute").checked=muted;muteBtn.textContent=muted?"🔇":"🔊";muteBtn.setAttribute("aria-pressed",String(muted));muteBtn.setAttribute("aria-label",muted?"Unmute timer sound":"Mute timer sound");muteBtn.title=muted?"Unmute timer sound":"Mute timer sound";}
  muteBtn.addEventListener("click",()=>{muted=!muted;write(muteKey,muted);updateMute();});
  $("settingsMute")?.addEventListener("change",event=>{muted=event.target.checked;write(muteKey,muted);updateMute();});
  updateMute();
  function toggleExpand(){
    if(dialog.open){dialog.close();return;}
    expanded.appendChild(root);dialog.showModal();expandBtn.textContent="⤢";expandBtn.setAttribute("aria-label","Collapse Breakroom");expandBtn.title="Collapse Breakroom";
  }
  dialog.addEventListener("close",()=>{home.appendChild(root);expandBtn.textContent="⛶";expandBtn.setAttribute("aria-label","Expand Breakroom");expandBtn.title="Expand Breakroom";if(returningToWork){returningToWork=false;$("contentInput")?.focus();}else expandBtn.focus();});
  expandBtn.addEventListener("click",toggleExpand);
  $("breakBack").addEventListener("click",goHome);$("breakReturn").addEventListener("click",returnToWork);
  $("breakNewRound").addEventListener("click",resetRound);
  $("breakSurprise").addEventListener("click",()=>{const pool=playable.filter(k=>k!==mode);openMode(shuffle(pool)[0]);});
  root.querySelectorAll("[data-br-mode]").forEach(button=>button.addEventListener("click",()=>openMode(button.dataset.brMode)));
  document.addEventListener("visibilitychange",()=>{if(document.hidden){pauseActive();if(mode)render();}});
  // Public integration points for the existing work timer only.
  window.DLBreakroom={
    isMuted:()=>muted,
    onTimerStart(){breakEnded=false;notice.hidden=true;if(mode)render();},
    onTimerReset(){breakEnded=false;notice.hidden=true;},
    onTimerEnd(){breakEnded=true;notice.hidden=false;abortRequest();pauseActive();if(mode)render();},
  };
  function finishRound(s,key,score){
    s.finished=true;s.paused=false;stopTicker();best(key,score);render();
  }
  function resume(s){
    if(breakEnded){setFeedback("Start another break to resume, or return to your DLs.");return;}
    s.paused=false;setFeedback();render();
  }
  function showPaused(s){
    if(s.finished)return false;
    if(breakEnded){activity.append(elt("p","Break complete. Your progress is saved for the next break.","br-message"),action("Return to DLs",returnToWork));return true;}
    if(s.paused){
      activity.append(elt("p","Ready when you are.","br-message"),action(mode==="target"&&s.score===0||mode==="typing"&&!s.typed?"Start":"Resume",()=>resume(s),"br-action br-primary"));
      return true;
    }
    return false;
  }
  function render(){
    stopTicker();
    const s=active();activity.innerHTML="";
    if(!s)return;
    $("breakNewRound").hidden=mode==="scores";
    if(breakEnded&&mode==="space"){activity.append(elt("p","Break complete. Your discovery is saved for your next break.","br-message"),action("Return to DLs",returnToWork));return;}
    if(mode==="target")renderTarget(s);
    else if(mode==="pattern")renderPattern(s);
    else if(mode==="typing")renderTyping(s);
    else if(["quiz","world","mystery","number"].includes(mode))renderQuestions(s);
    else if(mode==="word")renderWord(s);
    else if(mode==="space")renderSpace(s);
    else if(mode==="scores")renderScores();
  }
  function beginTick(s,onTick){
    lastTick=Date.now();
    ticker=setInterval(()=>{
      if(active()!==s||s.paused||s.finished||breakEnded){stopTicker();return;}
      const now=Date.now();s.remaining=Math.max(0,s.remaining-(now-lastTick));lastTick=now;onTick();
    },100);
  }
  function renderTarget(s){
    activity.appendChild(metrics(["Hits",s.score],["Time",elapsedLabel(s.remaining)],["Best",getRecord("target")]));
    if(s.finished){activity.append(elt("h4","Round complete!"),elt("p",s.score+" targets hit."),action("Play again",resetRound,"br-action br-primary"));return;}
    if(showPaused(s))return;
    const grid=elt("div",undefined,"br-target-grid");
    const hit=e=>{
      if(s.finished||s.paused||breakEnded)return;
      s.remaining=Math.max(0,s.remaining-(Date.now()-lastTick));
      if(!s.remaining){finishRound(s,"target",s.score);return;}
      if(e===s.target){s.score++;s.target=(s.target+1+Math.floor(Math.random()*15))%16;best("target",s.score);setFeedback("Nice hit!");}
      else{setFeedback("Find the glowing target.");s.remaining=Math.max(0,s.remaining-500);}
      render();
    };
    for(let i=0;i<16;i++){const tile=action(i===s.target?"◎":"·",()=>hit(i),"br-target"+(i===s.target?" br-hit":""));tile.setAttribute("aria-label",i===s.target?"Hit target":"Empty tile "+(i+1));grid.appendChild(tile);}
    activity.appendChild(grid);
    const timer=activity.querySelectorAll(".br-metric strong")[1];
    beginTick(s,()=>{timer.textContent=elapsedLabel(s.remaining);if(!s.remaining)finishRound(s,"target",s.score);});
  }
  function renderPattern(s){
    activity.appendChild(metrics(["Level",s.score+1],["Best",getRecord("pattern")]));
    if(s.finished){activity.append(elt("h4","Vault closed"),elt("p","You cleared "+s.score+" patterns."),action("Try again",resetRound,"br-action br-primary"));return;}
    if(showPaused(s))return;
    if(s.peek){
      activity.append(elt("p","Memorize this code","br-message"),elt("div",s.sequence.join("  ·  "),"br-code"),action("Hide & recall",()=>{s.peek=false;s.at=0;setFeedback();render();},"br-action br-primary"));
    }else{
      activity.append(elt("p","Recall the sequence ("+s.at+"/"+s.sequence.length+")","br-message"));
      const grid=elt("div",undefined,"br-pattern-grid");
      for(let i=1;i<=6;i++)grid.appendChild(action(String(i),()=>{
        if(s.finished||s.paused||breakEnded)return;
        if(i!==s.sequence[s.at]){setFeedback("The code was "+s.sequence.join(" – ")+".");finishRound(s,"pattern",s.score);return;}
        s.at++;
        if(s.at===s.sequence.length){s.score++;best("pattern",s.score);setFeedback("Correct!");if(s.sequence.length>=10){finishRound(s,"pattern",s.score);return;}s.sequence.push(1+Math.floor(Math.random()*6));s.peek=true;s.at=0;}
        render();
      },"br-target"));
      activity.appendChild(grid);
    }
  }
  function renderTyping(s){
    const stats=typingResult(s.typed,s.phrase,30000-s.remaining);
    activity.appendChild(metrics(["WPM",stats.wpm],["Time",elapsedLabel(s.remaining)],["Accuracy",stats.accuracy+"%"]));
    if(s.finished){activity.append(elt("h4","Typing score: "+stats.wpm+" WPM"),elt("p","Accuracy "+stats.accuracy+"% • Best "+getRecord("typing")+" WPM"),action("New text",resetRound,"br-action br-primary"));return;}
    if(showPaused(s))return;
    const display=elt("div",undefined,"br-typing-text");
    const paint=()=>{display.innerHTML="";for(let i=0;i<s.phrase.length;i++)display.appendChild(elt("span",s.phrase[i],i>=s.typed.length?"":s.typed[i]===s.phrase[i]?"br-correct":"br-wrong"));};
    paint();
    const input=elt("textarea",undefined,"br-typing-input");input.setAttribute("aria-label","Type the displayed sentence");input.value=s.typed;input.maxLength=s.phrase.length;input.spellcheck=false;input.autocomplete="off";
    input.addEventListener("paste",event=>event.preventDefault());
    const statsNodes=activity.querySelectorAll(".br-metric strong");
    input.addEventListener("input",()=>{if(s.paused||s.finished||breakEnded)return;s.typed=input.value.slice(0,s.phrase.length);paint();const current=typingResult(s.typed,s.phrase,30000-s.remaining);statsNodes[0].textContent=current.wpm;statsNodes[2].textContent=current.accuracy+"%";if(s.typed.length===s.phrase.length)finishRound(s,"typing",current.accuracy>=90?current.wpm:0);});
    activity.append(display,input);input.focus();
    beginTick(s,()=>{const current=typingResult(s.typed,s.phrase,30000-s.remaining);statsNodes[0].textContent=current.wpm;statsNodes[1].textContent=elapsedLabel(s.remaining);if(!s.remaining)finishRound(s,"typing",current.accuracy>=90?current.wpm:0);});
  }
  function renderQuestions(s){
    const key=mode;
    activity.appendChild(metrics(["Question",Math.min(s.index+1,s.deck.length)+"/"+s.deck.length],["Score",s.score],["Best",getRecord(key)]));
    if(key==="quiz"){
      const line=elt("div",undefined,"br-source");line.append(elt("small",s.source),action("Live trivia",()=>loadLiveQuiz(s),"br-action br-subtle"));if(s.source==="Open Trivia DB"){const link=elt("a","CC BY-SA 4.0");link.href="https://opentdb.com/api_config.php";link.target="_blank";link.rel="noopener noreferrer";line.appendChild(link);}activity.appendChild(line);
    }
    if(s.finished){activity.append(elt("h4","Round complete"),elt("p",s.score+" out of "+s.deck.length+" correct."),action("Play again",resetRound,"br-action br-primary"));return;}
    if(showPaused(s))return;
    const q=s.deck[s.index];activity.appendChild(elt("h4",q.prompt,"br-question"));
    const choices=elt("div",undefined,"br-choices");
    for(const choice of q.choices){
      const button=action(choice,()=>{
        if(s.answer!==null||s.paused||breakEnded)return;
        s.answer=choice;if(choice===q.answer){s.score++;best(key,s.score);}setFeedback(choice===q.answer?"Correct!":q.explanation);render();
      },"br-choice"+(s.answer!==null&&choice===q.answer?" br-good":s.answer===choice?" br-bad":""));
      button.disabled=s.answer!==null;choices.appendChild(button);
    }
    activity.appendChild(choices);
    if(s.answer!==null){activity.append(elt("p",q.explanation,"br-message"),action(s.index+1===s.deck.length?"Finish":"Next",()=>{s.answer=null;s.index++;setFeedback();if(s.index>=s.deck.length)finishRound(s,key,s.score);else render();},"br-action br-primary"));}
  }
  function renderWord(s){
    activity.appendChild(metrics(["Word",Math.min(s.index+1,s.deck.length)+"/"+s.deck.length],["Score",s.score],["Best",getRecord("word")]));
    if(s.finished){activity.append(elt("h4","Code cracked"),elt("p",s.score+" out of "+s.deck.length+" solved."),action("Play again",resetRound,"br-action br-primary"));return;}
    if(showPaused(s))return;
    const [word,clue]=s.deck[s.index];if(!s.cipher)s.cipher=scramble(word);
    activity.append(elt("div",s.cipher,"br-code"),elt("p",clue,"br-message"));
    const input=field("Your answer");input.maxLength=30;input.value=s.draft||"";
    input.addEventListener("input",()=>{s.draft=input.value;});
    const submit=()=>{if(s.answer!==null||s.paused||breakEnded)return;if(!input.value.trim())return;s.answer=input.value.trim().toUpperCase();if(s.answer===word){s.score++;best("word",s.score);}render();};
    const submitBtn=action("Check",submit,"br-action br-primary"),reveal=action("Reveal",()=>{s.answer="";render();});
    input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();submit();}});
    if(s.answer!==null){activity.append(elt("p",(s.answer===word?"Correct! ":"Answer: ")+word,"br-message"),action("Next",()=>{s.index++;s.answer=null;s.cipher=null;s.draft="";if(s.index>=s.deck.length)finishRound(s,"word",s.score);else render();},"br-action br-primary"));}
    else{activity.append(input,submitBtn,reveal);}
  }
  function renderSpace(s){
    if(s.live&&s.photos.length){
      const item=s.photos[s.photoIndex%s.photos.length];
      const img=elt("img",undefined,"br-space-image");img.alt=item.title;img.loading="lazy";img.referrerPolicy="no-referrer";img.src=item.image;img.addEventListener("error",()=>{img.hidden=true;setFeedback("Photo unavailable; the NASA description is still available.");});
      activity.append(img,elt("h4",item.title),elt("p",item.description,"br-message"),elt("small","Source: NASA Image and Video Library (see record for credits)","br-credit"));
      const source=elt("a","Open original NASA record");source.href="https://images.nasa.gov/details/"+encodeURIComponent(item.id);source.target="_blank";source.rel="noopener noreferrer";activity.append(source,action("Next photo",()=>{s.photoIndex++;render();},"br-action br-primary"),action("Space facts",()=>{s.live=false;render();}));
    }else{
      const [heading,body,symbol]=s.deck[s.index%s.deck.length];
      activity.append(elt("div",symbol,"br-space-art"),elt("h4",heading),elt("p",body,"br-message"),action("Next fact",()=>{s.index++;render();},"br-action br-primary"),action("Explore NASA photos",()=>loadNASA(s)));
    }
  }
  function renderScores(){
    for(const key of playable.filter(k=>k!=="space")){
      const line=elt("div",undefined,"br-score-line");line.append(elt("span",titles[key]),elt("strong",String(getRecord(key))+(key==="typing"?" WPM":"")));activity.appendChild(line);
    }
    activity.appendChild(elt("small","Personal scores saved on this browser.","br-credit"));
  }
  function validCache(key,ttl,validate){
    const c=read(key,null);return c&&Date.now()-c.at>=0&&Date.now()-c.at<ttl&&Array.isArray(c.items)&&c.items.length>0&&c.items.every(validate)?c.items:null;
  }
  async function fetchPublic(url){
    abortRequest();const epoch=apiEpoch;const controller=new AbortController();request=controller;
    const timeout=setTimeout(()=>controller.abort(),5000);
    try{const response=await fetch(url,{signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer"});if(!response.ok)throw Error("Unavailable");const data=await response.json();if(epoch!==apiEpoch)throw Error("Cancelled");return data;}
    finally{clearTimeout(timeout);if(request===controller)request=null;}
  }
  let lastQuizFetch=0;
  async function loadLiveQuiz(s){
    if(breakEnded||mode!=="quiz"||request)return;
    const cached=validCache(triviaCacheKey,3600000,q=>typeof q?.prompt==="string"&&typeof q?.answer==="string"&&Array.isArray(q.choices)&&q.choices.length===4&&q.choices.includes(q.answer)&&q.choices.every(x=>typeof x==="string"));
    if(cached){sessions.set("quiz",{...makeSession("quiz"),deck:shuffle(cached).slice(0,10),source:"Open Trivia DB"});setFeedback("Loaded cached live trivia.");render();return;}
    if(Date.now()-lastQuizFetch<6000){setFeedback("Please wait a few seconds before requesting new trivia.");return;}
    lastQuizFetch=Date.now();setFeedback("Loading free trivia…");
    try{
      const data=await fetchPublic(QUIZ_URL);
      if(active()!==s||mode!=="quiz"||breakEnded)return;
      const items=parseTrivia(data);
      if(!items.length)throw Error("Unavailable");
      write(triviaCacheKey,{at:Date.now(),items});
      sessions.set("quiz",{...makeSession("quiz"),deck:shuffle(items).slice(0,10),source:"Open Trivia DB"});setFeedback("Live science trivia loaded.");render();
    }catch{if(active()===s&&mode==="quiz"&&!breakEnded)setFeedback("Live trivia unavailable. Your local quiz still works.");}
  }
  async function loadNASA(s){
    if(breakEnded||mode!=="space"||request)return;
    const safeImage=p=>{try{return typeof p.title==="string"&&typeof p.description==="string"&&typeof p.id==="string"&&new URL(p.image).protocol==="https:"&&new URL(p.image).hostname.endsWith(".nasa.gov");}catch{return false;}};
    const cached=validCache(nasaCacheKey,86400000,safeImage);
    if(cached){s.photos=shuffle(cached);s.photoIndex=0;s.live=true;render();setFeedback("NASA photo collection loaded from cache.");return;}
    setFeedback("Loading NASA photos…");
    try{const data=await fetchPublic(NASA_URL);if(active()!==s||mode!=="space"||breakEnded)return;const items=parseNASA(data);if(!items.length)throw Error("Unavailable");write(nasaCacheKey,{at:Date.now(),items});s.photos=shuffle(items);s.photoIndex=0;s.live=true;setFeedback("NASA photos loaded.");render();}
    catch{if(active()===s&&mode==="space"&&!breakEnded)setFeedback("NASA is unavailable. Explore the offline space facts instead.");}
  }
})()
