(() => {
  const toggle = document.getElementById("wakeWordToggle");
  const status = document.getElementById("wakeStatus");
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!toggle || !status) return;

  let recognition = null;
  let running = false;
  let sessionActive = false;
  let silenceTimer = null;
  let restartTimer = null;

  const setStatus = (text, color = "#91a0b8") => {
    status.textContent = text;
    status.style.color = color;
  };

  function normalizeWithOffsets(value) {
    const source = String(value || "");
    let text = "";
    const offsets = [];

    for (let i = 0; i < source.length; i++) {
      const normalized = source[i]
        .toLocaleLowerCase("el-GR")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\p{L}\p{N}\s]/gu, " ");

      for (const char of normalized) {
        if (/\s/u.test(char)) {
          if (text && !text.endsWith(" ")) {
            text += " ";
            offsets.push(i);
          }
        } else {
          text += char;
          offsets.push(i);
        }
      }
    }

    const trimmed = text.trim();
    const leading = text.length - text.trimStart().length;
    return { text: trimmed, offsets: offsets.slice(leading, leading + trimmed.length) };
  }

  const wakePattern = /(?:^|\s)(?:hey\s+)?(?:zagkas?|zagka|ζαγκα(?:ς)?)(?=\s|$)/i;

  function resetSilenceTimer() {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      sessionActive = false;
      setStatus("Αναμονή για «Hey Zagkas»…", "#91a0b8");
    }, 5000);
  }

  function sendToAssistant(command) {
    const box = document.getElementById("input");
    const form = document.getElementById("form");
    if (!box || !form || !command.trim()) return;
    box.value = command.trim();
    form.requestSubmit();
  }

  function handleTranscript(transcript) {
    const spoken = transcript.trim();
    if (!spoken) return;

    const { text: normalized, offsets } = normalizeWithOffsets(spoken);
    const match = wakePattern.exec(normalized);

    if (!sessionActive) {
      if (!match) return;

      sessionActive = true;
      const remainderStart = match.index + match[0].length;
      const sourceStart = offsets[remainderStart] ?? spoken.length;
      const remainder = spoken.slice(sourceStart).trim();
      resetSilenceTimer();

      if (remainder.length > 1) {
        setStatus("Άκουσα: " + remainder, "#8bd7ff");
        sendToAssistant(remainder);
      } else {
        setStatus("Σε ακούω — πες την εντολή σου.", "#8fe3bc");
      }
      return;
    }

    resetSilenceTimer();

    // Αν επαναληφθεί το wake word μέσα στην ενεργή συνεδρία, αφαίρεσέ το.
    const command = match
      ? normalized.slice(match.index + match[0].length).trim()
      : spoken;

    if (!command) {
      setStatus("Σε ακούω…", "#8fe3bc");
      return;
    }

    setStatus("Στέλνω στον Ζάγκα: " + command, "#8bd7ff");
    sendToAssistant(command);
  }

  function start() {
    if (!Recognition) {
      toggle.checked = false;
      setStatus("Η αναγνώριση ομιλίας δεν υποστηρίζεται. Δοκίμασε Chrome ή Edge.", "#ff9b9b");
      return;
    }

    if (running) return;
    running = true;
    sessionActive = false;
    recognition = new Recognition();
    recognition.lang = "el-GR";
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = event => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          handleTranscript(event.results[i][0].transcript);
        }
      }
    };

    recognition.onerror = event => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        stop();
        toggle.checked = false;
        setStatus("Δεν δόθηκε άδεια μικροφώνου. Επίτρεψε την πρόσβαση από τον browser.", "#ff9b9b");
      } else if (event.error === "audio-capture") {
        setStatus("Δεν βρέθηκε μικρόφωνο.", "#ff9b9b");
      }
    };

    recognition.onend = () => {
      if (running) {
        clearTimeout(restartTimer);
        restartTimer = setTimeout(() => {
          if (!running) return;
          try { recognition.start(); } catch {}
        }, 500);
      }
    };

    try {
      recognition.start();
      setStatus("Ακούω για «Hey Zagkas»…", "#8fe3bc");
    } catch {
      running = false;
      toggle.checked = false;
      setStatus("Δεν ξεκίνησε το μικρόφωνο. Πάτησε ξανά και επίτρεψε την πρόσβαση.", "#ff9b9b");
    }
  }

  function stop() {
    running = false;
    sessionActive = false;
    clearTimeout(silenceTimer);
    clearTimeout(restartTimer);
    if (recognition) {
      recognition.onend = null;
      try { recognition.stop(); } catch {}
    }
    recognition = null;
    setStatus("Wake word ανενεργό.");
  }

  toggle.addEventListener("change", () => toggle.checked ? start() : stop());
  window.addEventListener("beforeunload", stop);
})();
