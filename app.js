/*
  N5 Sentence Translator PWA
  - EN↔JP (mixed)
  - Multiple Choice / Written (mixed)
  - NEVER auto-advances: user must press Next
*/
const $ = (id) => document.getElementById(id);

const screens = {
  setup: $("screenSetup"),
  game: $("screenGame"),
  done: $("screenDone"),
};

const state = {
  bank: [],
  session: [],
  idx: 0,
  correct: 0,
  wrongAttempts: 0,
  directionSetting: "mixed",
  modeSetting: "mixed",
  shuffle: "on",
  count: 10,
  current: null,
  currentDirection: null, // "en-jp" | "jp-en"
  currentMode: null,      // "mc" | "write"
  answeredCorrect: false,
  revealed: false,
  selectedChoice: null,
};

// ---------- PWA install ----------
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  $("installBtn").hidden = false;
});
$("installBtn").addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $("installBtn").hidden = true;
});

// ---------- utilities ----------
function showScreen(name){
  Object.values(screens).forEach(s => s.hidden = true);
  screens[name].hidden = false;
}
function shuffleArray(arr){
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function nfkc(s){ return (s ?? "").normalize("NFKC"); }

function normalizeEnglish(s){
  s = nfkc(s).trim().toLowerCase();
  s = s.replace(/[\u2019’]/g, "'"); // curly apostrophes
  s = s.replace(/[^a-z0-9\s']/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}
function stripFuriganaParensJP(s){
  // remove furigana like 私(わたし) or 私（わたし）
  return s.replace(/[（(]([ぁ-ゖァ-ヶー\s]+)[）)]/g, "");
}
function normalizeJapanese(s){
  s = nfkc(s).trim();
  s = stripFuriganaParensJP(s);
  s = s.replace(/[\s　]/g, "");
  s = s.replace(/[、。！？!?,.「」『』"']/g, "");
  return s;
}
function isCorrectWritten({direction, userInput, item}){
  const input = userInput ?? "";
  if (direction === "en-jp"){
    const norm = normalizeJapanese(input);
    const targets = [item.jp_plain, ...(item.jp_alts ?? [])].map(normalizeJapanese);
    return targets.includes(norm);
  } else {
    const norm = normalizeEnglish(input);
    const targets = [item.en, ...(item.en_alts ?? [])].map(normalizeEnglish);
    return targets.includes(norm);
  }
}
function displayTarget({direction, item}){
  return direction === "en-jp" ? (item.jp_display || item.jp_plain) : item.en;
}
function displayPrompt({direction, item}){
  return direction === "en-jp" ? item.en : (item.jp_display || item.jp_plain);
}
function pickDirection(){
  if (state.directionSetting === "mixed"){
    return Math.random() < 0.5 ? "en-jp" : "jp-en";
  }
  return state.directionSetting;
}
function pickMode(){
  if (state.modeSetting === "mixed"){
    return Math.random() < 0.5 ? "mc" : "write";
  }
  return state.modeSetting;
}
function setMetaPill(){
  const d = state.directionSetting === "mixed" ? "Mixed dir" : (state.directionSetting === "en-jp" ? "EN→JP" : "JP→EN");
  const m = state.modeSetting === "mixed" ? "Mixed mode" : (state.modeSetting === "mc" ? "MC" : "Written");
  $("metaPill").textContent = `${d} • ${m}`;
}

function resetQuestionUI(){
  state.answeredCorrect = false;
  state.revealed = false;
  state.selectedChoice = null;

  $("feedback").hidden = true;
  $("feedback").className = "feedback";

  $("nextBtn").disabled = true;

  $("writeInput").value = "";
  $("writeInput").disabled = false;

  $("choices").innerHTML = "";
  $("mcArea").hidden = true;
  $("writeArea").hidden = true;
}

function setFeedback(ok, html){
  const el = $("feedback");
  el.hidden = false;
  el.className = "feedback " + (ok ? "good" : "bad");
  el.innerHTML = html;
}

function buildChoices({direction, correctText}){
  const pool = state.bank
    .filter(x => x.id !== state.current.id)
    .map(x => direction === "en-jp" ? (x.jp_display || x.jp_plain) : x.en);

  const distractors = shuffleArray(pool).slice(0, 3);
  const all = shuffleArray([correctText, ...distractors]);

  return all.map((text, idx) => ({ key: `${state.current.id}-${idx}`, text }));
}

function renderMC(){
  $("mcArea").hidden = false;
  $("writeArea").hidden = true;

  const correctText = displayTarget({direction: state.currentDirection, item: state.current});
  const choices = buildChoices({direction: state.currentDirection, correctText});
  const wrap = $("choices");

  choices.forEach((c) => {
    const btn = document.createElement("button");
    btn.className = "choice";
    btn.type = "button";
    btn.textContent = c.text;
    btn.addEventListener("click", () => {
      [...wrap.querySelectorAll(".choice")].forEach(x => x.classList.remove("selected"));
      btn.classList.add("selected");
      state.selectedChoice = c.text;
    });
    wrap.appendChild(btn);
  });
}

function renderWritten(){
  $("mcArea").hidden = true;
  $("writeArea").hidden = false;
  $("writeInput").focus();
}

function renderQuestion(){
  resetQuestionUI();

  state.current = state.session[state.idx];
  state.currentDirection = pickDirection();
  state.currentMode = pickMode();

  $("progressPill").textContent = `Q ${state.idx + 1} / ${state.session.length}`;

  $("promptLabel").textContent = state.currentDirection === "en-jp" ? "Translate to Japanese" : "Translate to English";
  $("questionText").textContent = displayPrompt({direction: state.currentDirection, item: state.current});

  if (state.currentMode === "mc") renderMC();
  else renderWritten();
}

function showAnswer(){
  const target = displayTarget({direction: state.currentDirection, item: state.current});
  const extra = (state.currentDirection === "en-jp" && state.current.jp_plain !== target)
    ? `<div class="tiny muted">Plain: ${state.current.jp_plain}</div>` : "";
  setFeedback(true, `<div><b>Answer:</b> ${target}</div>${extra}`);
  state.revealed = true;
  $("nextBtn").disabled = false; // manual move on
}

function lockAfterCorrect(){
  state.answeredCorrect = true;
  $("nextBtn").disabled = false;
  $("writeInput").disabled = true;
}

function decorateMC(correctText, selectedText){
  const btns = [...$("choices").querySelectorAll(".choice")];
  btns.forEach((btn) => {
    if (btn.textContent === correctText) btn.classList.add("good");
    else if (btn.textContent === selectedText) btn.classList.add("bad");
  });
}

function gradeMC(){
  if (!state.selectedChoice){
    setFeedback(false, "Pick an option first.");
    return;
  }
  const correctText = displayTarget({direction: state.currentDirection, item: state.current});
  const ok = state.selectedChoice === correctText;

  decorateMC(correctText, state.selectedChoice);

  if (ok){
    state.correct += 1;
    $("correctCount").textContent = state.correct;
    setFeedback(true, "Correct ✅");
    lockAfterCorrect();
  } else {
    state.wrongAttempts += 1;
    $("wrongCount").textContent = state.wrongAttempts;
    setFeedback(false, `Not quite ❌<div class="tiny muted">Correct: <b>${correctText}</b></div>`);
    $("nextBtn").disabled = false; // never auto-advance
  }
}

function gradeWritten(){
  const input = $("writeInput").value;
  if (!input.trim()){
    setFeedback(false, "Type an answer first.");
    return;
  }
  const ok = isCorrectWritten({direction: state.currentDirection, userInput: input, item: state.current});
  const correctText = displayTarget({direction: state.currentDirection, item: state.current});

  if (ok){
    state.correct += 1;
    $("correctCount").textContent = state.correct;
    setFeedback(true, "Correct ✅");
    lockAfterCorrect();
  } else {
    state.wrongAttempts += 1;
    $("wrongCount").textContent = state.wrongAttempts;
    setFeedback(false, `Not quite ❌<div class="tiny muted">Correct: <b>${correctText}</b></div>`);
    $("nextBtn").disabled = false; // never auto-advance
  }
}

function submit(){
  if (state.answeredCorrect){
    setFeedback(true, "Already correct ✅ Tap Next when you're ready.");
    return;
  }
  if (state.currentMode === "mc") gradeMC();
  else gradeWritten();
}

function next(){
  state.idx += 1;
  if (state.idx >= state.session.length){
    finish();
    return;
  }
  renderQuestion();
}

function finish(){
  showScreen("done");
  $("scoreText").textContent = `${state.correct}/${state.session.length}`;
  $("doneCorrect").textContent = state.correct;
  $("doneWrong").textContent = state.wrongAttempts;
}

function startSession({count, shuffle}){
  state.count = count;
  state.shuffle = shuffle;

  const bank = shuffle === "on" ? shuffleArray(state.bank) : state.bank.slice();
  state.session = bank.slice(0, count);

  state.idx = 0;
  state.correct = 0;
  state.wrongAttempts = 0;

  $("correctCount").textContent = "0";
  $("wrongCount").textContent = "0";

  setMetaPill();
  showScreen("game");
  renderQuestion();
}

// ---------- event wiring ----------
$("count").addEventListener("input", () => {
  $("countLabel").textContent = $("count").value;
});

$("startBtn").addEventListener("click", () => {
  state.directionSetting = $("direction").value;
  state.modeSetting = $("mode").value;
  startSession({count: parseInt($("count").value, 10), shuffle: $("shuffle").value});
});

$("practiceBtn").addEventListener("click", () => {
  state.directionSetting = "mixed";
  state.modeSetting = "mixed";
  $("direction").value = "mixed";
  $("mode").value = "mixed";
  $("count").value = "5";
  $("countLabel").textContent = "5";
  startSession({count: 5, shuffle: "on"});
});

$("aboutBtn").addEventListener("click", () => {
  $("about").hidden = !$("about").hidden;
});

$("submitBtn").addEventListener("click", submit);
$("showBtn").addEventListener("click", showAnswer);
$("nextBtn").addEventListener("click", next);

$("writeInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") submit();
});

$("quitBtn").addEventListener("click", () => showScreen("setup"));
$("restartBtn").addEventListener("click", () => startSession({count: state.count, shuffle: state.shuffle}));
$("backBtn").addEventListener("click", () => showScreen("setup"));

// ---------- load data ----------
async function init(){
  if ("serviceWorker" in navigator){
    try { await navigator.serviceWorker.register("sw.js"); } catch {}
  }
  const res = await fetch("data/sentences.json", {cache: "no-store"});
  state.bank = await res.json();
  $("countLabel").textContent = $("count").value;
  showScreen("setup");
}
init();
