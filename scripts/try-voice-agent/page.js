import { AgentState, BrowserAudioInterface, ConversationAgent, InteractionType } from "@sarvam/voice-agents-sdk/browser";

const MAX_CALL_SECONDS = 110;
const { ids, token, missing } = window.settings;
const $ = (id) => document.getElementById(id);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Chosen at random, so hearing them proves that our variables arrived and not the agent's defaults.
const guardian = pick(["Farah Khan", "Meera Khan", "Anita Khan", "Leela Khan"]);
const [digit, word] = pick([["3", "three"], ["6", "six"], ["7", "seven"], ["9", "nine"]]);
const brief = `Child: Kabir. This week: Kabir forgot the test. The teacher suggests that he revises chapter ${digit}. Earlier: he also missed the unit test 10 days ago.`;

$("name").textContent = guardian;
$("chapter").textContent = `chapter ${digit}`;
if (missing.length) {
  $("missing").textContent = `Add these to .env.local and restart this server: ${missing.join(", ")}`;
  $("start").disabled = true;
}

let agent = null;
let timer = null;
const heard = { name: false, chapter: false };
let botSaid = "";

const show = (text) => ($("state").textContent = text);
function log(who, text) {
  const line = document.createElement("p");
  line.textContent = `${who}: ${text}`;
  $("log").append(line);
}

function listenFor(text) {
  botSaid += ` ${text}`;
  heard.name ||= new RegExp(guardian.split(" ")[0], "i").test(botSaid);
  heard.chapter ||= new RegExp(`chapter\\s*(${digit}|${word})\\b`, "i").test(botSaid);
  for (const key of ["name", "chapter"]) if (heard[key]) $(`${key}-result`).textContent = "in the agent’s words";
}

/** Runs once however the call ends: button, time limit, agent, lost connection or error. */
async function finish(why) {
  if (!agent) return;
  const ending = agent;
  agent = null;
  clearInterval(timer);
  $("end").disabled = true;
  await ending.stop().catch((error) => log("Problem", error.message));
  $("start").disabled = false;
  show(why);
  if ($("language").value === "Hindi") log("Note", "Hindi captions may spell the name in Devanagari, so trust your ears over the two results above.");
}

async function start() {
  $("start").disabled = true;
  // A new call must prove itself: nothing carries over from the last one.
  botSaid = "";
  for (const key of ["name", "chapter"]) {
    heard[key] = false;
    $(`${key}-result`).textContent = key === "name" ? "listen for it yourself" : "not heard yet";
  }
  $("log").replaceChildren();
  $("time").textContent = "";
  try {
    // Ask first, so a waiting permission question is not a paid minute.
    show("Waiting for the microphone");
    const microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
    microphone.getTracks().forEach((track) => track.stop());
  } catch (error) {
    $("start").disabled = false;
    return show(`No microphone: ${error.message}`);
  }

  const call = new ConversationAgent({
    apiKey: "", // The server adds the key.
    baseUrl: "/api/sarvam/",
    customHeaders: { Authorization: `Bearer ${token}` },
    config: {
      ...ids,
      user_identifier: "phase-0-test",
      user_identifier_type: "custom",
      interaction_type: InteractionType.CALL,
      input_sample_rate: 16000,
      output_sample_rate: 16000,
      agent_variables: { guardian_name: guardian, call_brief: brief },
      initial_language_name: $("language").value, // "English", not "en-IN".
    },
    audioInterface: new BrowserAudioInterface(),
    stateCallback: (state) => agent === call && show(state === AgentState.ERROR ? "The connection failed" : `Call: ${state}`),
    transcriptCallback: async ({ role, content }) => {
      log(role === "bot" ? "Agent" : "You", content);
      if (role === "bot") listenFor(content);
    },
    endCallback: async () => agent === call && finish("The agent ended the call"),
  });
  agent = call;
  $("end").disabled = false;

  try {
    await call.start();
    const from = Date.now();
    timer = setInterval(() => {
      const seconds = Math.round((Date.now() - from) / 1000);
      $("time").textContent = `${seconds} s`;
      if (seconds >= MAX_CALL_SECONDS) finish("Stopped at the time limit");
    }, 500);
    // The package does not report a dropped connection through endCallback.
    call.waitForDisconnect().then(() => agent === call && finish("The connection closed"));
    if (!(await call.waitForConnect(15)) && agent === call) await finish("Sarvam did not connect within 15 seconds");
  } catch (error) {
    log("Problem", `${error.name}: ${error.message}`);
    await finish("The call did not start");
  }
}

$("start").addEventListener("click", start);
$("end").addEventListener("click", () => finish("You ended the call"));
addEventListener("pagehide", () => finish("The page closed"));
