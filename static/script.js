
// =======================================
// 1. GET HTML ELEMENTS
// =======================================

const chatBox = document.getElementById("chat-box");

const userInput = document.getElementById("user-input");

const sendButton = document.getElementById("send-btn");

const chatForm = document.getElementById("chat-form");

const micButton = document.getElementById("mic-btn");

const voiceToggle = document.getElementById("voice-toggle");

const voiceStatus = document.getElementById("voice-status");

const languageSelect = document.getElementById("language-select");

const chatActions = document.getElementById("chat-actions");


// =======================================
// 2. INITIALIZE VARIABLES
// =======================================

let recognition = null;
let microphoneRequest = null;

let isListening = false;

let isProcessing = false;

let speechVersion = 0;

let recognitionError = false;

let pendingTranscript = "";

const canSpeak = "speechSynthesis" in window;

const microphonePermissionHelp =
    "Microphone access blocked. Open this page’s Site settings, set Microphone to Allow, and reload. " +
    "If it’s already allowed, check Windows Settings → Privacy & security → Microphone.";


// =======================================
// 2b. SEND BUTTON STATE
// =======================================

function updateSendButton() {

    sendButton.disabled =
        isProcessing ||
        isListening ||
        microphoneRequest ||
        !userInput.value.trim();

}


// =======================================
// 3. DISPLAY CHAT MESSAGES
// =======================================

function addMessage(sender, message, className, skipScroll, imageData) {

    const messageDiv = document.createElement("div");

    messageDiv.className = `message ${className}`;

    const isBot = className.includes("bot-message");


    // Assistant messages get a branded avatar

    if (isBot) {

        const avatar = document.createElement("div");

        avatar.className = "avatar";

        avatar.setAttribute("aria-hidden", "true");

        avatar.textContent = "✦";

        messageDiv.appendChild(avatar);

    }


    const body = document.createElement("div");

    body.className = "message-body";


    // Bot replies are Markdown; user messages stay plain text

    if (isBot) {

        body.innerHTML = renderMarkdown(message);

    } else {

        const messageText = document.createElement("p");

        messageText.textContent = message;

        body.appendChild(messageText);

    }


    // Generated picture sits above the controls

    if (isBot && imageData && imageData.data) {

        const picture = document.createElement("img");

        picture.className = "message-image";

        picture.src = "data:" +
            (imageData.mime || "image/png") +
            ";base64," +
            imageData.data;

        picture.alt = message || "Generated image";

        picture.loading = "lazy";

        body.appendChild(picture);

    }


    // Controls for this answer: Read Aloud, Voice, Stop

    if (sender === "Gemini AI" &&
        !className.includes("loading")) {

        const actions = document.createElement("div");

        actions.className = "message-actions";


        if (canSpeak) {

            const speakButton = document.createElement("button");

            speakButton.className = "speak-btn";

            speakButton.textContent = "🔊 Read Aloud";

            speakButton.type = "button";

            speakButton.addEventListener("click", function () {

                if (!isListening && !isProcessing && !microphoneRequest) {

                    speakText(message);

                }

            });

            actions.appendChild(speakButton);

        }


        // Voice response toggle for replies

        const voiceBtn = document.createElement("button");

        voiceBtn.className = "speak-btn msg-voice-btn";

        voiceBtn.type = "button";

        voiceBtn.disabled = !canSpeak;

        voiceBtn.addEventListener("click", function () {

            voiceToggle.checked = !voiceToggle.checked;

            voiceToggle.dispatchEvent(new Event("change"));

        });

        actions.appendChild(voiceBtn);


        // Stop playback

        const stopBtn = document.createElement("button");

        stopBtn.className = "speak-btn msg-stop-btn";

        stopBtn.type = "button";

        stopBtn.textContent = "⏹ Stop";

        stopBtn.disabled = !canSpeak;

        stopBtn.addEventListener("click", function () {

            stopSpeaking();

        });

        actions.appendChild(stopBtn);


        body.appendChild(actions);

        updateVoiceButtons();

    }

    messageDiv.appendChild(body);

    chatBox.appendChild(messageDiv);

    keepActionsLast();

    if (!skipScroll) {

        scrollChatToBottom();

    }

    return messageDiv;

}


// =======================================
// 3b. SMOOTH SCROLL + TYPING INDICATOR
// =======================================

function scrollChatToBottom(force) {

    const threshold = 120;

    const distanceFromBottom =
        chatBox.scrollHeight -
        chatBox.scrollTop -
        chatBox.clientHeight;

    if (force || distanceFromBottom < threshold) {

        chatBox.scrollTo({
            top: chatBox.scrollHeight,
            behavior: "smooth"
        });

    }

}


// The voice controls must always sit at the very end of
// the conversation, after every message and the indicator.

function keepActionsLast() {

    if (chatActions && chatBox.lastElementChild !== chatActions) {

        chatBox.appendChild(chatActions);

    }

}


function addTypingIndicator() {

    const indicator = document.createElement("div");

    indicator.className =
        "message bot-message typing-indicator";

    indicator.setAttribute("aria-hidden", "true");

    const avatar = document.createElement("div");

    avatar.className = "avatar";

    avatar.textContent = "✦";

    const body = document.createElement("div");

    body.className = "message-body";

    body.innerHTML =
        '<span class="typing-dots">' +
        "<span></span><span></span><span></span>" +
        '</span>';

    indicator.appendChild(avatar);

    indicator.appendChild(body);

    chatBox.appendChild(indicator);

    keepActionsLast();

    scrollChatToBottom(true);

    return indicator;

}


// =======================================
// 3c. MARKDOWN RENDERING
// =======================================

function escapeHtml(text) {

    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

}


function codeBlockHtml(block) {

    const lang = escapeHtml(block.lang || "text");

    const code = escapeHtml(block.code);

    return (
        '<div class="code-block">' +
            '<span class="code-lang">' + lang + "</span>" +
            '<button type="button" class="copy-btn" data-code="' +
            code +
            '">Copy</button>' +
            '<pre><code class="language-' + lang + '">' +
            code +
            "</code></pre>" +
        "</div>"
    );

}


// Convert a Markdown reply into safe HTML:
// headings, fenced code, lists, quotes, rules, links,
// bold / italic and inline code.

function renderMarkdown(source) {

    const raw = String(source == null ? "" : source)
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n");

    const codeBlocks = [];


    // 1. Pull fenced code blocks out first

    let text = raw.replace(
        /```([\w+#.-]*)[ \t]*\n?([\s\S]*?)(?:```|$)/g,
        function (match, lang, code) {

            codeBlocks.push({
                lang: (lang || "").trim(),
                code: code.replace(/\s+$/, "")
            });

            return "\u0000CODE" + (codeBlocks.length - 1) + "\u0000";

        }
    );


    // 2. Escape everything else

    text = escapeHtml(text);


    // 3. Protect inline code spans

    const inlineCodes = [];

    text = text.replace(/`([^`\n]+)`/g, function (match, code) {

        inlineCodes.push(code);

        return "\u0000INLINE" + (inlineCodes.length - 1) + "\u0000";

    });


    // 4. Headings and horizontal rules

    text = text.replace(/^######[ \t]+(.*)$/gm, "<h6>$1</h6>");
    text = text.replace(/^#####[ \t]+(.*)$/gm, "<h5>$1</h5>");
    text = text.replace(/^####[ \t]+(.*)$/gm, "<h4>$1</h4>");
    text = text.replace(/^###[ \t]+(.*)$/gm, "<h3>$1</h3>");
    text = text.replace(/^##[ \t]+(.*)$/gm, "<h2>$1</h2>");
    text = text.replace(/^#[ \t]+(.*)$/gm, "<h1>$1</h1>");
    text = text.replace(/^[ \t]*([-*_])[ \t]*(?:\1[ \t]*){2,}$/gm, "<hr>");


    // 5. Line pass: blockquotes and lists

    const lines = text.split("\n");

    const out = [];

    let listType = null;

    let inQuote = false;


    function closeList() {
        if (listType) {
            out.push(listType === "ul" ? "</ul>" : "</ol>");
            listType = null;
        }
    }


    function closeQuote() {
        if (inQuote) {
            out.push("</blockquote>");
            inQuote = false;
        }
    }


    for (let i = 0; i < lines.length; i++) {

        const line = lines[i];

        const quote = line.match(/^\s*(?:>|&gt;)\s?(.*)$/);

        if (quote) {

            closeList();

            if (!inQuote) {
                out.push("<blockquote>");
                inQuote = true;
            }

            out.push(quote[1]);

            continue;

        }

        closeQuote();

        const bullet = line.match(/^\s*[-*+]\s+(.*)$/);

        const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);

        if (bullet) {

            if (listType !== "ul") {
                closeList();
                out.push("<ul>");
                listType = "ul";
            }

            out.push("<li>" + bullet[1] + "</li>");

            continue;

        }

        if (numbered) {

            if (listType !== "ol") {
                closeList();
                out.push("<ol>");
                listType = "ol";
            }

            out.push("<li>" + numbered[1] + "</li>");

            continue;

        }

        closeList();

        out.push(line);

    }

    closeList();

    closeQuote();

    text = out.join("\n");


    // 6. Inline formatting

    text = text.replace(
        /\*\*\*([^*\n]+)\*\*\*/g,
        "<strong><em>$1</em></strong>"
    );

    text = text.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");

    text = text.replace(
        /(^|[^*\w])\*([^*\n]+)\*/g,
        "$1<em>$2</em>"
    );

    text = text.replace(
        /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );


    // 7. Restore inline code

    text = text.replace(/\u0000INLINE(\d+)\u0000/g, function (match, i) {
        return "<code>" + inlineCodes[Number(i)] + "</code>";
    });


    // 8. Group into blocks / paragraphs

    const blocks = text.split(/\n{2,}/);

    text = blocks.map(function (block) {

        const trimmed = block.trim();

        if (!trimmed) {
            return "";
        }

        if (/^<(h[1-6]|ul|ol|blockquote|pre|hr|div)\b/.test(trimmed)) {
            return trimmed;
        }

        if (trimmed.indexOf("\u0000CODE") !== -1) {

            return trimmed
                .split(/(\u0000CODE\d+\u0000)/)
                .map(function (part) {

                    if (/^\u0000CODE/.test(part)) {
                        return part;
                    }

                    return part.trim()
                        ? "<p>" + part.replace(/\n/g, "<br>") + "</p>"
                        : "";

                })
                .join("");

        }

        return "<p>" + trimmed.replace(/\n/g, "<br>") + "</p>";

    }).join("\n");


    // 9. Put the code blocks back

    text = text.replace(/\u0000CODE(\d+)\u0000/g, function (match, i) {
        return codeBlockHtml(codeBlocks[Number(i)]);
    });

    return text;

}


// Copy button inside a code block

function copyTextToClipboard(text, button) {

    function done() {

        const original = button.textContent;

        button.textContent = "Copied!";

        window.setTimeout(function () {
            button.textContent = original;
        }, 1600);

    }


    function fallback() {

        const area = document.createElement("textarea");

        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";

        document.body.appendChild(area);
        area.select();

        try {
            document.execCommand("copy");
        } catch (error) {
            // Clipboard unavailable
        }

        document.body.removeChild(area);

    }


    if (navigator.clipboard && navigator.clipboard.writeText) {

        navigator.clipboard.writeText(text)
            .then(done)
            .catch(function () {
                fallback();
                done();
            });

    } else {

        fallback();
        done();

    }

}


// =======================================
// 4. STOP SPEAKING
// =======================================

function stopSpeaking() {

    speechVersion++;

    if (canSpeak) {

        window.speechSynthesis.cancel();

    }

    if (!isListening && !isProcessing && !microphoneRequest) {

        voiceStatus.textContent = "Ready to listen";

    }

}


// =======================================
// 5. TEXT-TO-SPEECH
// =======================================

function speakText(text, language = languageSelect.value) {

    if (!canSpeak) {

        voiceStatus.textContent =
            "Text-to-speech is not supported.";

        return;

    }

    // Stop previous speech

    stopSpeaking();

    const currentVersion = speechVersion;


    // Remove common Markdown symbols

    const cleanText = text
        .replace(/```[\s\S]*?```/g, " Code example omitted. ")
        .replace(/[*#`]/g, "")
        .trim();

    if (!cleanText) {

        return;

    }


    // Create speech object

    const speech = new SpeechSynthesisUtterance(cleanText);


    // Configure voice properties

    speech.lang = language;

    speech.rate = 1.0;

    speech.pitch = 1.0;

    speech.volume = 1.0;


    // Select an available matching voice

    const voices = window.speechSynthesis.getVoices();

    const selectedVoice = voices.find(
        voice => voice.lang === language
    ) || voices.find(
        voice => voice.lang.split("-")[0] ===
                 language.split("-")[0]
    );

    if (selectedVoice) {

        speech.voice = selectedVoice;

    }


    // Speech starts

    speech.onstart = function () {

        if (currentVersion === speechVersion) {

            voiceStatus.textContent = "🔊 AI is speaking...";

        }

    };


    // Speech finishes

    speech.onend = function () {

        if (currentVersion === speechVersion) {

            voiceStatus.textContent = "Ready to listen";

        }

    };


    // Speech error

    speech.onerror = function (event) {

        if (currentVersion === speechVersion) {

            voiceStatus.textContent =
                "Speech error: " + event.error;

        }

    };


    // Speak the text

    window.speechSynthesis.speak(speech);

}


// =======================================
// 6. SEND MESSAGE TO GEMINI
// =======================================

async function sendMessage() {

    const message = userInput.value.trim();

    if (!message || isProcessing || isListening || microphoneRequest) {

        return;

    }

    stopSpeaking();

    isProcessing = true;

    const selectedLanguage = languageSelect.value;

    // Keep replies in the conversation they were asked in,
    // even if the user switches chats while waiting.

    const targetChatId = activeId;


    // Display user's message

    addMessage("You", message, "user-message");

    recordMessage("You", message, "user-message", targetChatId);

    userInput.value = "";

    micButton.disabled = true;

    updateSendButton();

    voiceStatus.textContent = "Gemini is thinking...";


    let loadingMessage = null;

    // Show a typing indicator while Gemini thinks
    loadingMessage = addTypingIndicator();

    let replyToSpeak = null;

    let statusMessage = "Ready to listen";

    try {

        // Send request to Flask

        const response = await fetch("/chat", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({ message, language: selectedLanguage })

        });


        // Receive JSON response

        const data = await response.json();

        loadingMessage.remove();


        if (response.ok && typeof data.reply === "string") {

            // Display AI answer (with a generated picture, if any)

            addMessage(
                "Gemini AI",
                data.reply,
                "bot-message",
                false,
                data.image
            );

            recordMessage(
                "Gemini AI",
                data.reply,
                "bot-message",
                targetChatId,
                data.image
            );

            // Prepare automatic voice output

            if (voiceToggle.checked && canSpeak) {

                replyToSpeak = data.reply;

            }

        } else {

            addMessage(
                "Error",
                data.error || "Unable to generate response.",
                "bot-message"
            );

            recordMessage(
                "Error",
                data.error || "Unable to generate response.",
                "bot-message",
                targetChatId
            );

            statusMessage = "Gemini request failed.";

        }

    } catch (error) {

        loadingMessage.remove();

        addMessage(
            "Error",
            "Unable to connect to the server.",
            "bot-message"
        );

        recordMessage(
            "Error",
            "Unable to connect to the server.",
            "bot-message",
            targetChatId
        );

        statusMessage = "Connection error.";

    } finally {

        isProcessing = false;

        updateSendButton();

        micButton.disabled = !recognition;

        voiceStatus.textContent = statusMessage;

        userInput.focus();

    }


    // Speak after completing the API request

    if (replyToSpeak && voiceToggle.checked) {

        speakText(replyToSpeak, selectedLanguage);

    }

}


// =======================================
// 7. SPEECH-TO-TEXT INITIALIZATION
// =======================================

const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;


if (SpeechRecognition && navigator.mediaDevices?.getUserMedia) {

    recognition = new SpeechRecognition();


    // Recognize one spoken question at a time

    recognition.continuous = false;

    recognition.interimResults = false;

    recognition.maxAlternatives = 1;


    // Microphone starts listening

    recognition.onstart = function () {

        microphoneRequest = null;
        isListening = true;
        micButton.disabled = false;

        recognitionError = false;

        micButton.classList.add("listening");

        micButton.setAttribute("aria-pressed", "true");

        updateSendButton();

        voiceStatus.textContent =
            "🎙️ Listening... Speak now.";

    };


    // Receive recognized speech

    recognition.onresult = function (event) {

        const transcript =
            event.results[0][0].transcript.trim();

        userInput.value = transcript;

        pendingTranscript = transcript;

        voiceStatus.textContent =
            "Voice recognized successfully.";

    };


    // Microphone stops listening

    recognition.onend = function () {

        microphoneRequest = null;
        isListening = false;
        micButton.disabled = false;

        micButton.classList.remove("listening");

        micButton.setAttribute("aria-pressed", "false");

        updateSendButton();

        if (!recognitionError) {

            voiceStatus.textContent = "Ready to listen";

        }


        // Automatically send recognized question

        if (pendingTranscript && !recognitionError) {

            pendingTranscript = "";

            sendMessage();

        } else {

            pendingTranscript = "";

        }

    };


    // Handle microphone errors

    recognition.onerror = function (event) {

        recognitionError = true;

        pendingTranscript = "";

        if (event.error === "not-allowed") {

            voiceStatus.textContent = microphonePermissionHelp;

        } else if (event.error === "service-not-allowed" || event.error === "network") {

            voiceStatus.textContent =
                "The browser’s speech service is unavailable. Try Google Chrome or type your message.";

        } else if (event.error === "no-speech") {

            voiceStatus.textContent =
                "No speech detected. Please try again.";

        } else if (event.error === "audio-capture") {

            voiceStatus.textContent =
                "Microphone not found.";

        } else {

            voiceStatus.textContent =
                "Speech recognition error: " + event.error;

        }

    };

} else {

    micButton.disabled = true;

    voiceStatus.textContent = window.isSecureContext
        ? "Speech recognition unavailable. Try Google Chrome."
        : "Open the app at http://127.0.0.1:5000 or use HTTPS to enable the microphone.";

}


// =======================================
// 8. MICROPHONE BUTTON EVENT
// =======================================

micButton.addEventListener("click", async function () {

    if (!recognition || isProcessing || microphoneRequest) {

        return;

    }

    // Stop listening if already active

    if (isListening) {

        recognition.stop();

        return;

    }

    // Stop AI speech before listening

    stopSpeaking();

    pendingTranscript = "";

    recognitionError = false;


    // Set recognition language

    recognition.lang = languageSelect.value;


    const permissionRequest = navigator.mediaDevices.getUserMedia({ audio: true });
    microphoneRequest = permissionRequest;
    micButton.disabled = true;
    updateSendButton();
    voiceStatus.textContent = "Waiting for microphone access…";

    try {
        const stream = await permissionRequest;
        // SpeechRecognition opens its own stream after the permission check.
        stream.getTracks().forEach(track => track.stop());
        if (microphoneRequest !== permissionRequest) {
            return;
        }
        voiceStatus.textContent = "Starting speech recognition…";
        recognition.start();
    } catch (error) {
        if (microphoneRequest !== permissionRequest) {
            return;
        }
        microphoneRequest = null;
        micButton.disabled = false;
        updateSendButton();

        if (error.name === "NotAllowedError" || error.name === "SecurityError") {
            voiceStatus.textContent = microphonePermissionHelp;
        } else if (error.name === "NotFoundError") {
            voiceStatus.textContent = "No microphone found. Connect one and try again.";
        } else if (error.name === "NotReadableError") {
            voiceStatus.textContent = "The microphone couldn’t be opened. Check the input device and close other apps using it.";
        } else {
            voiceStatus.textContent = "Unable to start speech recognition. Try again.";
        }
    }

});


// =======================================
// 9. VOICE RESPONSE TOGGLE
// =======================================

voiceToggle.addEventListener("change", function () {

    updateVoiceButtons();

    if (!voiceToggle.checked) {

        stopSpeaking();

    }

});


// Disable speech controls if unsupported

if (!canSpeak) {

    voiceToggle.checked = false;

    voiceToggle.disabled = true;

}


// =======================================
// 11. SEND BUTTON AND ENTER KEY
// =======================================

chatForm.addEventListener("submit", function (event) {

    event.preventDefault();

    sendMessage();

});


// Stop audio when leaving the page

window.addEventListener("pagehide", function () {
    if (microphoneRequest || isListening) {
        microphoneRequest = null;
        pendingTranscript = "";
        recognition.abort();
        micButton.disabled = false;
        updateSendButton();
    }
    stopSpeaking();
});


// =======================================
// 12. SIDEBAR, CONVERSATIONS, INIT
// =======================================

const app = document.getElementById("app");

const sidebarOpenBtn = document.getElementById("sidebar-open");

const sidebarCloseBtn = document.getElementById("sidebar-close");

const sidebarOverlay = document.getElementById("sidebar-overlay");

const newChatBtn = document.getElementById("new-chat-btn");

const chatList = document.getElementById("chat-list");


const STORAGE_KEY = "gemini-voice-conversations";

const ACTIVE_KEY = "gemini-voice-active-conversation";

const greetingText =
    "Hello! I am your voice assistant. " +
    "Type a message or click the microphone to speak with me.";


let conversations = [];

let activeId = null;


function isDesktopLayout() {

    return window.matchMedia("(min-width: 901px)").matches;

}


// ---------------------------------------
// Saved conversations (localStorage)
// ---------------------------------------

function loadConversations() {

    try {

        const raw = window.localStorage.getItem(STORAGE_KEY);

        const parsed = raw ? JSON.parse(raw) : [];

        if (Array.isArray(parsed)) {

            return parsed.filter(function (conv) {
                return conv &&
                    typeof conv.id === "string" &&
                    Array.isArray(conv.messages);
            });

        }

    } catch (error) {

        console.warn("Could not load saved conversations", error);

    }

    return [];

}


function saveConversations() {

    try {

        window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(conversations)
        );

    } catch (error) {

        // Likely a quota overrun (images are large) — drop the
        // picture data but keep the text history, then retry.

        try {

            const withoutImages = JSON.parse(
                JSON.stringify(conversations)
            );

            withoutImages.forEach(function (conv) {
                conv.messages.forEach(function (msg) {
                    delete msg.image;
                });
            });

            window.localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(withoutImages)
            );

            console.warn(
                "Storage full: saved history without images",
                error
            );

        } catch (retryError) {

            console.warn("Could not save conversations", retryError);

        }

    }

}


function saveActiveId() {

    try {

        window.localStorage.setItem(ACTIVE_KEY, activeId || "");

    } catch (error) {
        // Storage unavailable
    }

}


function makeConversation() {

    return {
        id: "c" + Date.now().toString(36) +
            Math.random().toString(36).slice(2, 8),
        title: "New chat",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: []
    };

}


function getActiveConversation() {

    for (let i = 0; i < conversations.length; i++) {

        if (conversations[i].id === activeId) {
            return conversations[i];
        }

    }

    return null;

}


// Store a message so it survives a refresh

function recordMessage(sender, text, className, targetId, imageData) {

    const conv = findConversation(targetId || activeId);

    if (!conv || typeof text !== "string") {
        return;
    }

    const stored = {
        sender: sender,
        text: text,
        className: className
    };

    // Keep the generated picture with its message
    if (imageData && imageData.data) {
        stored.image = {
            data: imageData.data,
            mime: imageData.mime
        };
    }

    conv.messages.push(stored);

    conv.updatedAt = Date.now();

    // First message becomes the chat title

    if (sender === "You" && conv.title === "New chat") {

        conv.title = text.length > 48
            ? text.slice(0, 48).trim() + "…"
            : text;

    }

    saveConversations();

    saveActiveId();

    renderConversationList();

}


// ---------------------------------------
// Rendering
// ---------------------------------------

function renderConversation(conv) {

    stopSpeaking();

    chatBox.innerHTML = "";

    if (!conv || !conv.messages.length) {

        addMessage("Gemini AI", greetingText, "bot-message", true);

    } else {

        conv.messages.forEach(function (stored) {

            addMessage(
                stored.sender,
                stored.text,
                stored.className || "bot-message",
                true,
                stored.image
            );

        });

    }

    keepActionsLast();

    scrollChatToBottom(true);

}


function renderConversationList() {

    if (!chatList) {
        return;
    }

    chatList.innerHTML = "";

    const sorted = conversations.slice().sort(function (a, b) {
        return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

    sorted.forEach(function (conv) {

        const item = document.createElement("div");

        item.className =
            "sidebar-item" + (conv.id === activeId ? " active" : "");

        item.setAttribute("role", "button");
        item.setAttribute("tabindex", "0");

        const title = document.createElement("span");

        title.className = "chat-item-title";

        title.textContent = conv.title || "New chat";

        item.appendChild(title);

        const remove = document.createElement("button");

        remove.type = "button";
        remove.className = "chat-item-delete";
        remove.setAttribute("aria-label", "Delete conversation");
        remove.textContent = "🗑";

        remove.addEventListener("click", function (event) {
            event.stopPropagation();
            deleteConversation(conv.id);
        });

        item.appendChild(remove);

        item.addEventListener("click", function () {
            openConversation(conv.id);
        });

        item.addEventListener("keydown", function (event) {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openConversation(conv.id);
            }
        });

        chatList.appendChild(item);

    });

}


function findConversation(id) {

    for (let i = 0; i < conversations.length; i++) {

        if (conversations[i].id === id) {
            return conversations[i];
        }

    }

    return null;

}


function openConversation(id) {

    if (id === activeId) {
        return;
    }

    const conv = findConversation(id);

    if (!conv) {
        return;
    }

    activeId = id;

    saveActiveId();

    renderConversation(conv);

    renderConversationList();

    if (!isDesktopLayout()) {
        app.classList.remove("sidebar-open");
    }

}


function deleteConversation(id) {

    const index = conversations.findIndex(function (conv) {
        return conv.id === id;
    });

    if (index === -1) {
        return;
    }

    conversations.splice(index, 1);

    if (!conversations.length) {
        conversations.push(makeConversation());
    }

    if (activeId === id) {
        activeId = conversations[0].id;
        renderConversation(getActiveConversation());
    }

    saveConversations();

    saveActiveId();

    renderConversationList();

}


function startNewChat() {

    stopSpeaking();

    const conv = makeConversation();

    conversations.push(conv);

    activeId = conv.id;

    saveConversations();

    saveActiveId();

    renderConversation(conv);

    renderConversationList();

    if (!isDesktopLayout()) {
        app.classList.remove("sidebar-open");
    }

    userInput.focus();

}


// ---------------------------------------
// Sidebar controls
// ---------------------------------------

sidebarOpenBtn.addEventListener("click", function () {

    if (isDesktopLayout()) {
        app.classList.toggle("sidebar-hidden");
    } else {
        app.classList.toggle("sidebar-open");
    }

});


sidebarCloseBtn.addEventListener("click", function () {

    if (isDesktopLayout()) {
        app.classList.add("sidebar-hidden");
    } else {
        app.classList.remove("sidebar-open");
    }

});


sidebarOverlay.addEventListener("click", function () {

    app.classList.remove("sidebar-open");

});


newChatBtn.addEventListener("click", startNewChat);


// Copy buttons inside code blocks

chatBox.addEventListener("click", function (event) {

    const button = event.target.closest
        ? event.target.closest(".copy-btn")
        : null;

    if (!button) {
        return;
    }

    copyTextToClipboard(button.getAttribute("data-code") || "", button);

});


// Keep the send button in sync with the input

userInput.addEventListener("input", updateSendButton);


// ---------------------------------------
// Theme: Dark / Night
// ---------------------------------------

const THEME_KEY = "gemini-voice-theme";

const themeLightBtn = document.getElementById("theme-light");

const themeDarkBtn = document.getElementById("theme-dark");

const themeNightBtn = document.getElementById("theme-night");

const THEMES = ["light", "dark", "night"];


function applyTheme(theme) {

    const value = THEMES.indexOf(theme) !== -1 ? theme : "dark";

    document.body.dataset.theme = value;

    const buttons = [
        [themeLightBtn, "light"],
        [themeDarkBtn, "dark"],
        [themeNightBtn, "night"]
    ];

    buttons.forEach(function (entry) {

        const isActive = entry[1] === value;

        entry[0].classList.toggle("active", isActive);

        entry[0].setAttribute("aria-pressed", String(isActive));

    });

    try {
        window.localStorage.setItem(THEME_KEY, value);
    } catch (error) {
        // Storage unavailable
    }

}


themeLightBtn.addEventListener("click", function () {
    applyTheme("light");
});


themeDarkBtn.addEventListener("click", function () {
    applyTheme("dark");
});


themeNightBtn.addEventListener("click", function () {
    applyTheme("night");
});


// Every answer carries its own Voice button; keep them all
// in sync with the hidden master switch.

function updateVoiceButtons() {

    const on = voiceToggle.checked;

    const buttons = document.querySelectorAll(".msg-voice-btn");

    for (let i = 0; i < buttons.length; i++) {

        const btn = buttons[i];

        btn.classList.toggle("off", !on);

        btn.setAttribute("aria-pressed", String(on));

        btn.textContent = (on ? "🔊" : "🔇") + " Voice";

    }

}


// ---------------------------------------
// Boot: restore what the user had
// ---------------------------------------

conversations = loadConversations();

if (!conversations.length) {
    conversations.push(makeConversation());
}

let storedActiveId = null;

try {
    storedActiveId = window.localStorage.getItem(ACTIVE_KEY);
} catch (error) {
    // Storage unavailable
}

activeId = findConversation(storedActiveId)
    ? storedActiveId
    : conversations[0].id;

renderConversation(getActiveConversation());

renderConversationList();


// Restore theme and voice button state

let savedTheme = null;

try {
    savedTheme = window.localStorage.getItem(THEME_KEY);
} catch (error) {
    // Storage unavailable
}

applyTheme(THEMES.indexOf(savedTheme) !== -1 ? savedTheme : "dark");

updateVoiceButtons();


// Empty input = nothing to send

updateSendButton();
