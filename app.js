const pages = {
  landing: document.getElementById("page-landing"),
  setup: document.getElementById("page-setup"),
  interview: document.getElementById("page-interview"),
  result: document.getElementById("page-result"),
};
const stepsEls = Array.from(document.querySelectorAll(".step"));
const ctaStart = document.getElementById("ctaStart");
const toInterview = document.getElementById("toInterview");
const restartBtn = document.getElementById("restartBtn");
const roleSelect = document.getElementById("roleSelect");
const levelSelect = document.getElementById("levelSelect");
const resumeInput = document.getElementById("resumeInput");
const resumeMeta = document.getElementById("resumeMeta");
const interviewRole = document.getElementById("interviewRole");
const interviewLevel = document.getElementById("interviewLevel");
const resumeContext = document.getElementById("resumeContext");
const atsList = document.getElementById("atsList");
const atsOutput = document.getElementById("atsOutput");
const atsGenBtn = document.getElementById("atsGenBtn");
const atsCopyBtn = document.getElementById("atsCopyBtn");
const atsDownloadBtn = document.getElementById("atsDownloadBtn");
const atsKeywords = document.getElementById("atsKeywords");
const atsScore = document.getElementById("atsScore");
const atsIncludeMissing = document.getElementById("atsIncludeMissing");
const chatMessages = document.getElementById("chatMessages");
const chatText = document.getElementById("chatText");
const sendBtn = document.getElementById("sendBtn");
const micBtn = document.getElementById("micBtn");
const micStatus = document.getElementById("micStatus");
const voiceBtn = document.getElementById("voiceBtn");
const micMeter = document.getElementById("micMeter");
const micLevel = document.getElementById("micLevel");
const endInterview = document.getElementById("endInterview");
const scoreOverall = document.getElementById("scoreOverall");
const feedbackList = document.getElementById("feedbackList");
let resultChart;
let recognition;
let collecting = false;
let micActive = false;
let voiceOn = true;
let audioContext;
let analyser;
let meterSource;
let meterRAF;
let meterStream;
const transcript = [];
const interviewState = { questions: [], index: 0 };
let setupState = {
  role: roleSelect.value,
  level: levelSelect.value,
  resumeText: "",
};
function routeTo(hash) {
  const r = hash.replace("#/", "") || "";
  const key = r === "" ? "landing" : r;
  Object.values(pages).forEach(p => p.classList.remove("active"));
  if (pages[key]) pages[key].classList.add("active");
  stepsEls.forEach(s => s.style.opacity = s.dataset.step === key ? "1" : "0.6");
}
function pushRoute(key) {
  location.hash = `#/${key}`;
  routeTo(location.hash);
}
function readFile(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(file);
  });
}
async function handleResumeChange() {
  const f = resumeInput.files?.[0];
  if (!f) {
    resumeMeta.textContent = "";
    setupState.resumeText = "";
    return;
  }
  resumeMeta.textContent = `${f.name} • ${(f.size / 1024).toFixed(1)} KB`;
  try {
    const txt = await readFile(f);
    setupState.resumeText = String(txt).slice(0, 8000);
  } catch {
    setupState.resumeText = "";
  }
  resumeContext.textContent = setupState.resumeText ? setupState.resumeText.slice(0, 600) : "No preview";
  renderATS(setupState.resumeText, setupState.role);
}
function addMsg(text, who) {
  const el = document.createElement("div");
  el.className = `msg ${who}`;
  el.textContent = text;
  chatMessages.appendChild(el);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  if (who === "ai" && voiceOn) speak(text);
  transcript.push({ who, text, t: Date.now() });
}
function aiPrompt(question, context) {
  return new Promise((resolve) => {
    const base = [
      "Can you walk me through a recent project and your role in it?",
      "How do you approach debugging complex issues?",
      "Describe a time you improved a process or system.",
      "What trade-offs did you make in a design decision?",
      "How do you collaborate across teams?",
    ];
    const q = question?.trim() ? question.trim() : base[Math.floor(Math.random() * base.length)];
    const hint = context ? " Based on your resume, focus on relevant experience." : "";
    setTimeout(() => resolve(`Let's discuss: ${q}.${hint}`), 600);
  });
}
function aiRespond(userText) {
  return new Promise((resolve) => {
    const t = userText.trim();
    const len = Math.max(1, t.length);
    const score = Math.min(100, Math.round(40 + len % 60));
    const segments = [
      "Clear communication",
      "Structured reasoning",
      "Relevant examples",
      "Technical depth",
      "Conciseness",
    ];
    const s = segments[Math.floor(Math.random() * segments.length)];
    setTimeout(() => resolve({ reply: `Noted. I appreciate your ${s}. Can you elaborate further?`, score }), 800);
  });
}
function initInterview() {
  chatMessages.innerHTML = "";
  addMsg("Welcome. I will ask you a few questions aligned with your role.", "ai");
  interviewState.questions = getQuestionBank(setupState.role, setupState.level);
  interviewState.index = 0;
  askNextQuestion();
  interviewRole.textContent = setupState.role;
  interviewLevel.textContent = setupState.level;
  resumeContext.textContent = setupState.resumeText ? setupState.resumeText.slice(0, 600) : "No preview";
}
function finalizeResults() {
  const analysis = analyzeTranscript(transcript);
  scoreOverall.textContent = String(analysis.overall);
  feedbackList.innerHTML = "";
  analysis.feedback.forEach(f => {
    const li = document.createElement("li");
    const h = document.createElement("h3");
    h.textContent = f.title;
    const p = document.createElement("p");
    p.textContent = f.text;
    li.appendChild(h);
    li.appendChild(p);
    feedbackList.appendChild(li);
  });
  const actionList = document.getElementById("actionList");
  if (actionList) {
    actionList.innerHTML = "";
    analysis.actions.forEach(a => {
      const li = document.createElement("li");
      li.textContent = a;
      actionList.appendChild(li);
    });
  }
  const data = {
    labels: ["Communication", "Problem Solving", "Technical", "Clarity", "Confidence"],
    datasets: [{
      label: "Score",
      data: [
        analysis.scores.communication,
        analysis.scores.problemSolving,
        analysis.scores.technical,
        analysis.scores.clarity,
        analysis.scores.confidence,
      ],
      backgroundColor: "rgba(124,77,255,0.25)",
      borderColor: "rgba(124,77,255,0.9)",
      pointBackgroundColor: "rgba(0,179,255,0.9)",
    }]
  };
  const ctx = document.getElementById("resultChart").getContext("2d");
  if (resultChart) resultChart.destroy();
  resultChart = new Chart(ctx, {
    type: "radar",
    data,
    options: {
      scales: { r: { angleLines: { display: false }, suggestedMin: 0, suggestedMax: 100, grid: { color: "rgba(255,255,255,0.08)" }, ticks: { display: false } } },
      plugins: { legend: { display: false } }
    }
  });
}
function analyzeTranscript(items) {
  const userTexts = items.filter(i => i.who === "user").map(i => i.text);
  const text = userTexts.join(" ");
  const words = text.trim().split(/\s+/).filter(Boolean);
  const avgLen = userTexts.length ? Math.round(words.length / userTexts.length) : 0;
  const hasNumbers = /\d|%/.test(text);
  const hasStructure = /(situation|task|action|result|star)/i.test(text);
  const examples = /(for example|e\\.g\\.|such as)/i.test(text) ? 1 : 0;
  const tradeoffs = /(trade-?off|alternatives|pros and cons|compromise)/i.test(text) ? 1 : 0;
  const techTerms = ["api","latency","throughput","database","sql","nosql","cache","redis","kafka","microservice","scalability","complexity","algorithm","architecture","deployment","testing","unit","integration","observability","metrics"];
  let techHits = 0;
  techTerms.forEach(t => { if (new RegExp(`\\b${t}\\b`, "i").test(text)) techHits++; });
  const fillers = (text.match(/\b(um|uh|like|you know)\b/gi) || []).length;
  const activeVoice = (text.match(/\b(I led|I designed|I implemented|I owned|I delivered)\b/gi) || []).length;
  const communication = clamp(65 + Math.max(0, 20 - fillers*3) + Math.min(10, avgLen), 50, 95);
  const problemSolving = clamp(60 + tradeoffs*20 + examples*10, 50, 95);
  const technical = clamp(55 + techHits*5, 50, 95);
  const clarity = clamp(60 + (hasNumbers?15:0) + (hasStructure?15:0), 50, 95);
  const confidence = clamp(60 + activeVoice*10, 50, 95);
  const overall = Math.round((communication + problemSolving + technical + clarity + confidence) / 5);
  const feedback = [];
  if (hasNumbers) {
    feedback.push({ title: "Impact Quantification", text: "Good use of metrics. Continue tying outcomes to measurable results to strengthen credibility." });
  } else {
    feedback.push({ title: "Add Metrics", text: "Quantify impact with numbers, percentages, or time saved to make outcomes concrete." });
  }
  if (hasStructure) {
    feedback.push({ title: "Structured Answers", text: "Clear structure observed. Maintain a consistent flow to guide the interviewer." });
  } else {
    feedback.push({ title: "Use STAR", text: "Frame answers using Situation, Task, Action, Result to improve coherence." });
  }
  if (tradeoffs) {
    feedback.push({ title: "Design Trade-offs", text: "Trade-off awareness is strong. Keep contrasting alternatives and rationale." });
  } else {
    feedback.push({ title: "Discuss Alternatives", text: "Compare options and explain why you chose one. Mention pros/cons and constraints." });
  }
  if (techHits >= 3) {
    feedback.push({ title: "Technical Depth", text: "You referenced relevant technical topics. Consider adding brief details on decisions and their impact." });
  } else {
    feedback.push({ title: "Increase Technical Detail", text: "Add specifics on systems, data, performance, and trade-offs to show depth." });
  }
  if (fillers > 3) {
    feedback.push({ title: "Reduce Fillers", text: "Minimize filler words. Pause briefly instead to retain clarity and confidence." });
  }
  const actions = [
    "Prepare 3 metric-backed stories with outcomes and lessons.",
    "Practice STAR on recent projects for 2–3 minutes each.",
    "List 2 alternatives for a key design and why you chose one.",
    "Summarize a complex issue in 30 seconds, then deep dive.",
    "Record a mock answer and remove filler words on playback.",
  ];
  return {
    overall,
    scores: { communication, problemSolving, technical, clarity, confidence },
    feedback,
    actions
  };
}
function clamp(v, min, max) { return Math.max(min, Math.min(max, Math.round(v))) }
function startRecognition() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    updateMicStatus("Voice recognition not supported in this browser", true);
    return;
  }
  if (recognition) {
    try { recognition.stop(); } catch {}
  }
  recognition = new SR();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = "en-US";
  recognition.onstart = () => {
    micBtn.setAttribute("aria-pressed", "true");
    micActive = true;
    updateMicStatus("Listening…");
    stopSpeak();
    startMeter();
  };
  recognition.onend = () => {
    micBtn.setAttribute("aria-pressed", "false");
    micActive = false;
    updateMicStatus("Mic idle");
    stopMeter();
  };
  recognition.onresult = (e) => {
    const t = Array.from(e.results).map(r => r[0].transcript).join(" ");
    chatText.value = t;
  };
  recognition.onerror = (e) => {
    micBtn.setAttribute("aria-pressed", "false");
    micActive = false;
    const code = e.error || "error";
    if (code === "not-allowed" || code === "service-not-allowed") {
      updateMicStatus("Mic permission blocked. Allow microphone.", true);
    } else if (code === "network") {
      updateMicStatus("Speech service unreachable. Try again.", true);
    } else if (code === "no-speech") {
      updateMicStatus("No speech detected. Speak clearly.", true);
    } else {
      updateMicStatus("Mic error. Retry or use text.", true);
    }
  };
  recognition.start();
}
function stopRecognition() {
  try {
    if (recognition) recognition.stop();
  } catch {}
}
function startMeter() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
  if (audioContext) return;
  navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
    meterStream = stream;
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    meterSource = audioContext.createMediaStreamSource(stream);
    meterSource.connect(analyser);
    const tick = () => {
      analyser.getByteTimeDomainData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        const v = (dataArray[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / dataArray.length);
      const pct = Math.min(100, Math.max(0, Math.round(rms * 200)));
      if (micLevel) micLevel.style.width = pct + "%";
      meterRAF = requestAnimationFrame(tick);
    };
    tick();
  }).catch(() => {
    updateMicStatus("Mic access denied. Enable in browser settings.", true);
  });
}
function stopMeter() {
  try {
    if (meterRAF) cancelAnimationFrame(meterRAF);
    meterRAF = null;
    if (micLevel) micLevel.style.width = "0%";
    if (meterSource) meterSource.disconnect();
    meterSource = null;
    if (analyser) analyser.disconnect();
    analyser = null;
    if (audioContext) audioContext.close();
    audioContext = null;
    if (meterStream) meterStream.getTracks().forEach(t => t.stop());
    meterStream = null;
  } catch {}
}
function updateMicStatus(msg, isError = false) {
  if (!micStatus) return;
  micStatus.textContent = msg;
  micStatus.setAttribute("data-state", isError ? "error" : "info");
}
function speak(text) {
  const s = window.speechSynthesis;
  if (!s) return;
  try { s.cancel(); } catch {}
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 1;
  u.pitch = 1;
  s.speak(u);
}
function stopSpeak() {
  const s = window.speechSynthesis;
  if (!s) return;
  try { s.cancel(); } catch {}
}
async function ensureMicPermission() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach(t => t.stop());
    return true;
  } catch (e) {
    updateMicStatus("Mic access denied. Enable in browser settings.", true);
    return false;
  }
}
function checkSecureContext() {
  const host = location.hostname;
  const secure = window.isSecureContext || host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "::";
  if (!secure) {
    updateMicStatus("Open via http://localhost:8000 for mic access.", true);
  }
  return secure;
}
ctaStart.addEventListener("click", () => {
  pushRoute("setup");
});
resumeInput.addEventListener("change", handleResumeChange);
roleSelect.addEventListener("change", () => setupState.role = roleSelect.value);
levelSelect.addEventListener("change", () => setupState.level = levelSelect.value);
roleSelect.addEventListener("change", () => {
  setupState.role = roleSelect.value;
  renderATS(setupState.resumeText, setupState.role);
});
toInterview.addEventListener("click", () => {
  pushRoute("interview");
  initInterview();
});
sendBtn.addEventListener("click", async () => {
  const t = chatText.value.trim();
  if (!t || collecting) return;
  collecting = true;
  addMsg(t, "user");
  chatText.value = "";
  const { reply } = await aiRespond(t);
  addMsg(reply, "ai");
  collecting = false;
  setTimeout(() => {
    askNextQuestion();
  }, 700);
});
chatText.addEventListener("keydown", (e) => {
  if (e.key === "Enter") sendBtn.click();
});
micBtn.addEventListener("click", async () => {
  const okSecure = checkSecureContext();
  if (!okSecure) return;
  const ok = await ensureMicPermission();
  if (!ok) return;
  if (micActive) {
    stopRecognition();
    stopMeter();
  } else {
    startRecognition();
  }
});
atsGenBtn?.addEventListener("click", () => {
  const missing = analyzeATSResume(setupState.resumeText, setupState.role).missing;
  const includeMissing = !!atsIncludeMissing?.checked;
  const out = generateATS(setupState.resumeText, setupState.role, setupState.level, includeMissing ? missing : []);
  atsOutput.textContent = out;
});
atsCopyBtn?.addEventListener("click", async () => {
  const text = atsOutput.textContent || "";
  if (!text) return;
  try { await navigator.clipboard.writeText(text); } catch {}
});
atsDownloadBtn?.addEventListener("click", () => {
  const text = atsOutput.textContent || "";
  if (!text) return;
  const blob = new Blob([text], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ats_resume.txt";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});
voiceBtn.addEventListener("click", () => {
  voiceOn = !voiceOn;
  voiceBtn.setAttribute("aria-pressed", voiceOn ? "true" : "false");
  if (!voiceOn) stopSpeak();
});
endInterview.addEventListener("click", () => {
  pushRoute("result");
  stopSpeak();
  stopRecognition();
  stopMeter();
  finalizeResults();
});
restartBtn.addEventListener("click", () => {
  pushRoute("");
});
window.addEventListener("hashchange", () => {
  stopSpeak();
  stopRecognition();
  stopMeter();
  routeTo(location.hash);
});
routeTo(location.hash);
function getQuestionBank(role, level) {
  const base = [
    "Walk me through a recent project and your role.",
    "Describe a challenging problem you solved and how.",
    "Explain a design decision with trade-offs you considered.",
    "Tell me about collaboration with cross-functional teams.",
    "What would you improve in a previous system you built?",
    "How do you ensure quality and reliability?",
  ];
  if (role === "Software Engineer") {
    return [
      "Design an API for a feature you shipped and its endpoints.",
      "How would you scale a read-heavy service under sudden traffic?",
      "Discuss debugging a production incident and the root cause.",
      "Explain caching strategy and consistency trade-offs.",
      "Walk through testing pyramid you applied and why.",
      "Share a time you reduced latency; what changed?",
    ];
  }
  if (role === "Product Manager") {
    return [
      "Define success metrics for a new feature launch.",
      "Prioritize a roadmap with conflicting stakeholder needs.",
      "Explain a decision using data from experiments.",
      "Describe handling a missed delivery and your actions.",
      "Outline a GTM plan for a new product.",
      "How do you translate research into requirements?",
    ];
  }
  if (role === "Data Scientist") {
    return [
      "Choose a model for a classification task and justify.",
      "Explain feature engineering that boosted performance.",
      "Discuss experiment design and significance.",
      "Handle data drift in production pipelines.",
      "Trade-offs between interpretability and accuracy.",
      "How do you monitor and retrain models?",
    ];
  }
  if (role === "UX Designer") {
    return [
      "Describe your user research approach for a redesign.",
      "Map a flow and identify friction points.",
      "Explain accessibility improvements you implemented.",
      "Discuss prototyping and iteration process.",
      "How do you measure design impact?",
      "Maintain a design system across teams.",
    ];
  }
  if (role === "DevOps Engineer") {
    return [
      "Design a CI/CD pipeline for microservices and rollbacks.",
      "Explain observability stack and key SLOs you track.",
      "Scale infrastructure cost-effectively under variable load.",
      "Harden container supply chain and secrets management.",
      "Incident response runbooks and postmortem improvements.",
      "Blue/green vs canary deployments trade-offs.",
    ];
  }
  if (role === "QA Engineer") {
    return [
      "Build a test strategy across unit, integration, e2e.",
      "Automate flaky tests and stabilize pipelines.",
      "Design exploratory testing for complex user flows.",
      "Measure quality using defect trends and coverage.",
      "Shift-left testing and collaboration with devs.",
      "Data-driven tests and environment management.",
    ];
  }
  if (role === "Security Engineer") {
    return [
      "Threat-model a new API and mitigations.",
      "Design authN/Z and least-privilege access.",
      "Handle secrets, key rotation, and audit trails.",
      "Respond to an incident and lessons learned.",
      "Secure SDLC and automated checks in CI.",
      "Zero trust architecture considerations.",
    ];
  }
  if (role === "Mobile Developer") {
    return [
      "Optimize app performance and startup time.",
      "Design offline-first sync strategy.",
      "Handle app navigation and state management.",
      "Accessibility and device compatibility testing.",
      "Release tooling and crash analytics.",
      "Push notifications and background tasks.",
    ];
  }
  if (role === "Data Engineer") {
    return [
      "Design a batch/stream pipeline with reliability.",
      "Data modeling principles and partitioning.",
      "Handle schema evolution and backfills.",
      "Optimize queries and storage formats.",
      "Metadata, lineage, and governance.",
      "Orchestrators and failure recovery.",
    ];
  }
  if (role === "Cloud Architect") {
    return [
      "Choose services for a multi-tier app on cloud.",
      "Design multi-region resilience and failover.",
      "Cost optimization with right-sizing and autoscaling.",
      "Network architecture: VPC, subnets, security groups.",
      "Landing zone and account structure.",
      "Observability and compliance considerations.",
    ];
  }
  if (role === "Business Analyst") {
    return [
      "Elicit requirements from diverse stakeholders.",
      "Create process maps and identify bottlenecks.",
      "Define KPIs and build dashboards.",
      "Run discovery workshops and document outcomes.",
      "Prioritize backlog by business value.",
      "Manage change and measure impact.",
    ];
  }
  return base;
}
function askNextQuestion() {
  if (interviewState.index >= interviewState.questions.length) {
    addMsg("That concludes the planned questions. Click End Interview to see results.", "ai");
    return;
  }
  const qNum = interviewState.index + 1;
  const q = interviewState.questions[interviewState.index];
  addMsg(`Question ${qNum}: ${q}`, "ai");
  interviewState.index += 1;
}
function renderATS(text, role) {
  if (!atsList) return;
  const result = analyzeATSResume(text, role);
  atsList.innerHTML = "";
  result.issues.forEach(i => {
    const li = document.createElement("li");
    li.textContent = i;
    atsList.appendChild(li);
  });
  if (!atsOutput.textContent) {
    atsOutput.textContent = "Click Generate ATS-friendly to create a clean plain-text version.";
  }
  if (atsKeywords) {
    atsKeywords.innerHTML = "";
    result.missing.forEach(k => {
      const span = document.createElement("span");
      span.className = "tag";
      span.textContent = k;
      atsKeywords.appendChild(span);
    });
  }
  if (atsScore) {
    atsScore.textContent = `${result.coverage}% keywords coverage`;
  }
}
function analyzeATSResume(text, role) {
  const t = (text || "").toLowerCase();
  const sections = ["summary","experience","education","skills","projects"];
  const missingSections = sections.filter(s => !new RegExp(`\\b${s}\\b`).test(t));
  const hasTables = /\|.{2,}\|/.test(text || "");
  const nonAscii = /[^\x00-\x7F]/.test(text || "");
  const manySpaces = / {3,}/.test(text || "");
  const hasDates = /(20\\d{2}|19\\d{2})/.test(text || "") || /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(text || "");
  const bullets = (text || "").split(/\n/).filter(l => /^[\-\*\u2022]/.test(l.trim())).length;
  const kws = roleKeywords(role);
  let keywordHits = 0;
  const missing = [];
  kws.forEach(k => {
    if (new RegExp(`\\b${k}\\b`, "i").test(text || "")) {
      keywordHits++;
    } else {
      missing.push(k);
    }
  });
  const issues = [];
  if (missingSections.length) issues.push(`Add sections: ${missingSections.join(", ")}`);
  if (!hasDates) issues.push("Add consistent date ranges (e.g., Jan 2023 – Dec 2024)");
  if (!bullets) issues.push("Use bullet points starting with '-' for achievements");
  if (manySpaces) issues.push("Avoid multi-column or spaced layouts; use single column");
  if (hasTables) issues.push("Remove tables; use simple headings and bullets");
  if (nonAscii) issues.push("Remove special symbols; stick to ASCII characters");
  const coverage = Math.round((keywordHits / Math.max(1, kws.length)) * 100);
  if (coverage < 30) issues.push("Include more role keywords to improve ATS matching");
  if (!issues.length) issues.push("Your resume looks ATS-friendly. Consider fine-tuning keywords.");
  return { issues, missing, coverage };
}
function roleKeywords(role) {
  if (role === "Software Engineer") return ["javascript","typescript","react","node","api","rest","graphql","aws","docker","kubernetes","sql","nosql","testing","microservices","ci","cd"];
  if (role === "Product Manager") return ["roadmap","okr","kpi","user research","a/b","prioritization","stakeholder","backlog","launch","gtm","requirements"];
  if (role === "Data Scientist") return ["python","pandas","numpy","scikit","tensorflow","pytorch","model","feature","ml","pipeline","statistics","experiment"];
  if (role === "UX Designer") return ["wireframes","prototype","figma","usability","accessibility","user research","interaction","design system","visual design"];
  if (role === "DevOps Engineer") return ["ci","cd","observability","monitoring","prometheus","grafana","slo","blue green","canary","kubernetes","docker","infrastructure","terraform","incident"];
  if (role === "QA Engineer") return ["testing","unit","integration","e2e","automation","coverage","flaky","regression","selenium","cypress","quality","defect"];
  if (role === "Security Engineer") return ["auth","authorization","oauth","oidc","least privilege","secrets","vault","audit","sdlc","threat model","zero trust","encryption"];
  if (role === "Mobile Developer") return ["ios","android","swift","kotlin","react native","flutter","performance","accessibility","crash","analytics","push","background"];
  if (role === "Data Engineer") return ["spark","kafka","etl","elt","warehouse","lake","delta","parquet","schema","partitioning","airflow","orchestration","lineage"];
  if (role === "Cloud Architect") return ["aws","azure","gcp","vpc","subnet","security group","autoscaling","load balancer","multi region","failover","landing zone","cost"];
  if (role === "Business Analyst") return ["requirements","stakeholder","process","workflow","kpi","dashboard","analysis","value","backlog","change management"];
  return ["communication","problem solving","teamwork","leadership","planning"];
}
function generateATS(text, role, level, missingKeywords = []) {
  const bullets = (text || "").split(/\n/).map(l => l.trim()).filter(l => /^(\-|\*|\u2022)/.test(l)).map(l => l.replace(/^(\-|\*|\u2022)\s*/, "")).slice(0, 6);
  const kw = roleKeywords(role).map(k => k.toUpperCase()).join(", ");
  const missingLine = missingKeywords.length ? `\nSuggested Keywords\n ${missingKeywords.map(k => k.toUpperCase()).join(", ")}` : "";
  const lines = [
    "Name",
    "Email | Phone | Location | LinkedIn | GitHub",
    "",
    "Summary",
    ` ${level} ${role} with impact-driven outcomes and ${bullets.length ? "selected achievements below" : "relevant experience"}.`,
    "",
    "Skills",
    ` ${kw}`,
    missingLine,
    "",
    "Experience",
    " Company — Title | Location | MMM YYYY – MMM YYYY",
    " - Led X to achieve Y, resulting in Z",
    " - Built A using B to improve C by D%",
    " - Collaborated with E to deliver F under G constraints",
    "",
    "Projects",
    " Project — Role | Tech",
    " - Problem, solution, impact (metrics)",
    "",
    "Education",
    " Degree, Institution | MMM YYYY",
    "",
    bullets.length ? "Selected Achievements" : "",
    ...bullets.map(b => ` - ${b}`),
  ].filter(Boolean);
  return lines.join("\n");
}
