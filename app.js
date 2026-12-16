(() => {
  "use strict";

  const STORAGE_KEYS = {
    MASTERED: "vn_mastered_v1",
    CHECKED: "vn_checked_v1",
    QUIZ_BEST: "vn_quiz_best_v1",
    WRONG_NOTES: "vn_wrong_notes_v1",
    STREAK: "vn_streak_v1",
    MEMOS: "vn_memos_v1",
    REWARDS: "vn_rewards_v1",
    TUTORIAL_SEEN: "vn_tutorial_seen_v1",
    SELECTED_PACK: "vn_selected_pack_v1",
    CACHED_ENVELOPES: "vn_cached_envelopes_v2",
    AUTH_KEY: "vn_auth_key_v1",
    THEME: "vn_theme_v1"
  };

  // 비밀번호 원문은 절대 코드에 저장되지 않으며, PBKDF2-SHA256 Salt와 파생 키 해시만 보관합니다.
  const AUTH_CONFIG = {
    SALT_BASE64: "3wrndLT/dEiHRfNhH/8c3Q==",
    KEY_HASH_HEX: "ab940112c690dc0aad83f8e785cb67ff0359a7a16b8e07b0c1b1773442506a84",
    ITERATIONS: 150000
  };

  // --- 상태 ---
  const state = {
    aesKey: null,
    appInitialized: false,
    packs: [],
    selectedPackId: localStorage.getItem(STORAGE_KEYS.SELECTED_PACK) || "level1-basics",
    activeTab: "home",
    flowSubtab: "timeline",
    searchQuery: "",
    searchCategory: "전체",
    cardFilter: "전체",
    cardDeck: [],
    cardIndex: 0,
    cardFlipped: false,
    dailyCard: null,
    dailyRevealed: false,
    mastered: new Set(JSON.parse(localStorage.getItem(STORAGE_KEYS.MASTERED) || "[]")),
    checked: new Set(JSON.parse(localStorage.getItem(STORAGE_KEYS.CHECKED) || "[]")),
    quizBest: JSON.parse(localStorage.getItem(STORAGE_KEYS.QUIZ_BEST) || "{}"),
    wrongNotes: new Set(JSON.parse(localStorage.getItem(STORAGE_KEYS.WRONG_NOTES) || "[]")),
    streak: JSON.parse(localStorage.getItem(STORAGE_KEYS.STREAK) || '{"count":0,"lastDate":""}'),
    memos: JSON.parse(localStorage.getItem(STORAGE_KEYS.MEMOS) || "{}"),
    rewards: new Set(JSON.parse(localStorage.getItem(STORAGE_KEYS.REWARDS) || "[]")),
    quiz: {
      mode: "intro", // intro | playing | result | simList | simPlaying | simResult
      isWrongNoteMode: false,
      questions: [],
      index: 0,
      score: 0,
      answered: false,
      selectedOpt: null,
      wrongList: []
    },
    sim: {
      activeSim: null,
      turnIndex: 0,
      totalScore: 0,
      maxScore: 0,
      history: [],
      turnAnswered: false
    },
    schedulerType: "japan",
    calcTab: "margin",
    tutIndex: 0,
    aiFabOpen: false,
    lastFocusedFlow: null,
    lastFocusedDoc: null,
    lastFocusedTerm: null
  };

  // --- 유틸 ---
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2200);
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEYS.MASTERED, JSON.stringify([...state.mastered]));
    localStorage.setItem(STORAGE_KEYS.CHECKED, JSON.stringify([...state.checked]));
    localStorage.setItem(STORAGE_KEYS.QUIZ_BEST, JSON.stringify(state.quizBest));
    localStorage.setItem(STORAGE_KEYS.WRONG_NOTES, JSON.stringify([...state.wrongNotes]));
    localStorage.setItem(STORAGE_KEYS.STREAK, JSON.stringify(state.streak));
    localStorage.setItem(STORAGE_KEYS.MEMOS, JSON.stringify(state.memos));
    localStorage.setItem(STORAGE_KEYS.REWARDS, JSON.stringify([...state.rewards]));
    localStorage.setItem(STORAGE_KEYS.SELECTED_PACK, state.selectedPackId);
  }

  function getTodayKey(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function recordDailyStreak() {
    const today = getTodayKey(0);
    const yesterday = getTodayKey(-1);
    if (state.streak.lastDate === today) return;
    if (state.streak.lastDate === yesterday) {
      state.streak.count = (state.streak.count || 0) + 1;
    } else {
      state.streak.count = 1;
    }
    state.streak.lastDate = today;
    saveState();
  }

  // --- 카드별 내 회사 메모 UI ---
  function renderMemoBlock(memoKey) {
    const text = state.memos[memoKey] || "";
    if (text) {
      return `
        <div class="memo-wrap" data-memo-key="${escapeHtml(memoKey)}">
          <div class="memo-saved-box">
            <p class="memo-saved-text">📝 ${escapeHtml(text)}</p>
            <button class="memo-trigger-btn" data-memo-edit="${escapeHtml(memoKey)}" type="button">수정</button>
          </div>
        </div>`;
    }
    return `
      <div class="memo-wrap" data-memo-key="${escapeHtml(memoKey)}">
        <button class="memo-trigger-btn" data-memo-edit="${escapeHtml(memoKey)}" type="button">+ 📝 내 회사 메모 남기기</button>
      </div>`;
  }

  function bindMemoBlocks(container) {
    container.querySelectorAll("[data-memo-edit]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const key = btn.dataset.memoEdit;
        const wrap = btn.closest(".memo-wrap");
        const cur = state.memos[key] || "";
        wrap.innerHTML = `
          <div class="memo-editor">
            <textarea class="memo-input" rows="2" placeholder="예: 우리 팀 담당자, 톡방 이름, 주의사항 등...">${escapeHtml(cur)}</textarea>
            <div class="memo-editor-actions">
              ${cur ? `<button class="small-pill-btn" data-memo-del type="button" style="color:var(--accent);">삭제</button>` : ""}
              <button class="small-pill-btn" data-memo-cancel type="button">취소</button>
              <button class="small-pill-btn" data-memo-save type="button" style="background:var(--primary);color:#fff;border-color:var(--primary);">저장</button>
            </div>
          </div>`;
        const ta = wrap.querySelector(".memo-input");
        ta.focus();
        ta.addEventListener("click", (ev) => ev.stopPropagation());

        wrap.querySelector("[data-memo-cancel]").addEventListener("click", (ev) => {
          ev.stopPropagation();
          wrap.outerHTML = renderMemoBlock(key);
          bindMemoBlocks(container);
        });
        if (wrap.querySelector("[data-memo-del]")) {
          wrap.querySelector("[data-memo-del]").addEventListener("click", (ev) => {
            ev.stopPropagation();
            delete state.memos[key];
            saveState();
            wrap.outerHTML = renderMemoBlock(key);
            bindMemoBlocks(container);
            showToast("메모를 삭제했어요.");
          });
        }
        wrap.querySelector("[data-memo-save]").addEventListener("click", (ev) => {
          ev.stopPropagation();
          const val = ta.value.trim();
          if (val) state.memos[key] = val;
          else delete state.memos[key];
          saveState();
          wrap.outerHTML = renderMemoBlock(key);
          bindMemoBlocks(container);
          showToast(val ? "내 회사 메모를 저장했어요 📝" : "메모를 비웠어요.");
        });
      });
    });
  }

  // --- 단계 정복 깜짝 보상 ---
  function openRewardModal(packId) {
    const pack = state.packs.find((p) => p.id === packId);
    const reward =
      pack && window.VENDOR_TOOLS && window.VENDOR_TOOLS.LEVEL_REWARDS[pack.level];
    if (!reward) return;
    $("#rewardBadgeLabel").textContent = pack ? `${pack.badge} 정복!` : "단계 정복!";
    $("#rewardTitle").textContent = reward.title;
    $("#rewardMsg").textContent = reward.msg;
    $("#rewardCouponBox").textContent = reward.coupon;
    $("#rewardModal").classList.remove("hidden");
  }

  function checkAndTriggerReward(packId, quizScore = 0) {
    if (!packId || packId === "all") return;
    if (state.rewards.has(packId)) return;
    const pack = state.packs.find((p) => p.id === packId);
    if (!pack || !window.VENDOR_TOOLS || !window.VENDOR_TOOLS.LEVEL_REWARDS[pack.level]) return;
    const terms = pack.terms || [];
    const allMastered = terms.length > 0 && terms.every((t) => state.mastered.has(t.id));
    if (allMastered || quizScore >= 90) {
      state.rewards.add(packId);
      saveState();
      openRewardModal(packId);
    }
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      document.body.removeChild(ta);
      return ok;
    }
  }

  // --- AI 질문 프롬프트 생성 & 모달 ---
  function buildAiPrompt(type, item) {
    const roleIntro = "나는 H&B·뷰티 유통 벤더사에서 영업·마케팅·무역 서류 실무를 배우고 있어.";
    if (type === "term") {
      return `${roleIntro}
지금 '${item.term}${item.full ? ` (${item.full})` : ""}' 개념을 공부 중이야.
- 요약 뜻: ${item.short}
- 설명: ${item.detail}

이 개념을 실무에서 헷갈리지 않도록 아래 3가지로 친절하게 더 설명해 줘!
1. 초보자도 바로 이해되는 쉬운 비유
2. 실제 회사(협력사·유통사·포워더 소통)에서 쓰이는 대화 예시
3. 실무에서 가장 자주 하는 실수나 주의할 점`;
    }
    if (type === "flow") {
      const actionsText = (item.actions || []).map((a, i) => `${i + 1}) ${a}`).join("\n");
      return `${roleIntro}
지금 업무 흐름 중 '${item.sectionTitle || "실무 흐름"} - ${item.step}단계: ${item.title}'를 공부하고 있어.
- 핵심 내용: ${item.summary}
- 주요 할 일:
${actionsText}

이 단계에서 내가 실제로 일을 처리할 때:
1. 어떤 순서로 누구에게 무엇을 먼저 확인해야 하는지
2. 현장에서 자주 터지는 돌발 상황과 대처법
3. 바로 써먹을 수 있는 짧은 메일/메신저 멘트 예시
를 알기 쉽게 알려줘!`;
    }
    if (type === "doc") {
      return `${roleIntro}
지금 필수 서류 중 '${item.code} (${item.name})'에 대해 공부 중이야.
- 설명: ${item.desc}

이 서류가 왜 필요한지, 작성하거나 검수할 때 절대 놓치면 안 되는 항목과 실제 실수 사례를 쉽게 알려줘!`;
    }
    if (type === "quiz") {
      const opts = (item.options || []).map((o, i) => `${i + 1}. ${o}`).join("\n");
      if (item.answered) {
        const myPick = item.selectedOpt !== null && item.selectedOpt !== undefined ? `${item.selectedOpt + 1}번` : "미선택";
        return `${roleIntro}
아래 실무 퀴즈를 풀었는데 더 깊이 이해하고 싶어!

[문제] ${item.question}
[보기]
${opts}
- 내가 고른 답: ${myPick} / 정답: ${item.answer + 1}번
- 기본 해설: ${item.explanation}

왜 ${item.answer + 1}번이 정답인지, 그리고 다른 보기들은 왜 실무에서 적절하지 않은지 실제 업무 상황을 예로 들어 쉽게 설명해 줘!`;
      }
      return `${roleIntro}
아래 실무 퀴즈를 푸는 중인데 헷갈려서 힌트와 개념 설명을 듣고 싶어!

[문제] ${item.question}
[보기]
${opts}

정답을 바로 맞힐 수 있도록 핵심 개념과 실무 상황을 쉽게 설명해 줘!`;
    }
    if (type === "searchQuery") {
      return `${roleIntro}
지금 '${item.query}'에 대해 찾아보고 있는데 잘 모르겠어.
벤더사(화장품·H&B 유통) 영업·마케팅·무역 실무 관점에서 '${item.query}'가 무슨 뜻이고, 실제 업무에서 어떻게 쓰이는지 쉬운 비유와 대화 예시로 설명해 줘!`;
    }
    if (type === "general") {
      return `${roleIntro}
지금 '${item.label}' 단계를 공부하고 있어.
이 단계에서 가장 중요하게 챙겨야 할 핵심 흐름과 실무에서 자주 헷갈리는 용어/실수 포인트를 알기 쉽게 정리해 줘!`;
    }
    return roleIntro;
  }

  function getCurrentScreenAiContext() {
    const data = getMergedData();
    const currentPack = state.packs.find((p) => p.id === state.selectedPackId);
    const packLabel =
      state.selectedPackId === "all"
        ? "전체 단계 통합 학습"
        : currentPack
          ? `${currentPack.badge} ${currentPack.title}`
          : "벤더사 영업·마케팅";

    // 1) 플래시카드 탭: 현재 보고 있는 카드
    if (state.activeTab === "cards" && state.cardDeck.length > 0) {
      const card = state.cardDeck[state.cardIndex];
      if (card) {
        return {
          label: `🃏 ${card.term}`,
          prompt: buildAiPrompt("term", card)
        };
      }
    }

    // 2) 퀴즈 탭: 현재 풀고 있는 문제 또는 실전 상황극
    if (state.activeTab === "quiz" && state.quiz.mode === "simPlaying" && state.sim.activeSim) {
      const sim = state.sim.activeSim;
      const turn = (state.sim.activeTurns || sim.turns)[state.sim.turnIndex];
      if (turn) {
        return {
          label: `🎭 ${sim.badge} (상황 ${state.sim.turnIndex + 1})`,
          prompt: `나는 H&B·뷰티 유통 벤더사에서 영업·마케팅·무역 실무를 배우고 있어.\n지금 실전 상황극 '${sim.title}'의 아래 상황을 연습 중이야:\n\n[${turn.sender}] "${turn.msg}"\n\n실제 회사에서 이런 연락을 받았을 때 가장 프로답게 대처하는 방법과, 바로 보낼 수 있는 답장 멘트 예시를 쉽게 알려줘!`
        };
      }
    }
    if (state.activeTab === "quiz" && state.quiz.mode === "playing") {
      const q = state.quiz.questions[state.quiz.index];
      if (q) {
        return {
          label: `🎯 퀴즈 ${state.quiz.index + 1}번 (${q.category || "실무"})`,
          prompt: buildAiPrompt("quiz", {
            ...q,
            answered: state.quiz.answered,
            selectedOpt: state.quiz.selectedOpt
          })
        };
      }
    }

    // 3) 흐름 탭: 최근 펼친 단계 또는 필수 서류
    if (state.activeTab === "flow") {
      if (state.flowSubtab === "timeline" && state.lastFocusedFlow) {
        return {
          label: `🗺️ ${state.lastFocusedFlow.step}단계 · ${state.lastFocusedFlow.title}`,
          prompt: buildAiPrompt("flow", state.lastFocusedFlow)
        };
      }
      if (state.flowSubtab === "docs" && state.lastFocusedDoc) {
        return {
          label: `📄 ${state.lastFocusedDoc.code} (${state.lastFocusedDoc.name})`,
          prompt: buildAiPrompt("doc", state.lastFocusedDoc)
        };
      }
      if (state.flowSubtab === "docs" && data.documents.length > 0) {
        const d = data.documents[0];
        return {
          label: `📄 필수 서류 (${d.code} 등)`,
          prompt: buildAiPrompt("doc", d)
        };
      }
    }

    // 4) 용어검색 탭: 최근 선택한 용어 or 검색어/첫 검색 결과
    if (state.activeTab === "search") {
      const q = state.searchQuery.trim();
      if (state.lastFocusedTerm) {
        return {
          label: `🔍 ${state.lastFocusedTerm.term}`,
          prompt: buildAiPrompt("term", state.lastFocusedTerm)
        };
      }
      if (q) {
        const matched = data.terms.find((t) =>
          `${t.term} ${t.full} ${t.short}`.toLowerCase().includes(q.toLowerCase())
        );
        if (matched) {
          return {
            label: `🔍 ${matched.term}`,
            prompt: buildAiPrompt("term", matched)
          };
        }
        return {
          label: `🔍 ‘${q}’ 질문`,
          prompt: buildAiPrompt("searchQuery", { query: q })
        };
      }
    }

    // 5) 홈 탭: 오늘의 1분 복습 카드
    if (state.activeTab === "home" && state.dailyCard) {
      return {
        label: `⚡ 오늘의 카드 · ${state.dailyCard.term}`,
        prompt: buildAiPrompt("term", state.dailyCard)
      };
    }

    return {
      label: `📚 ${packLabel}`,
      prompt: buildAiPrompt("general", { label: packLabel })
    };
  }

  function setAiFabOpen(open) {
    state.aiFabOpen = open;
    const popover = $("#aiFabPopover");
    const backdrop = $("#aiFabBackdrop");
    const btn = $("#aiFabBtn");
    const icon = $("#aiFabIcon");

    if (open) {
      const ctx = getCurrentScreenAiContext();
      $("#aiFabContextLabel").textContent = `📌 ${ctx.label}`;
      popover.classList.remove("hidden");
      backdrop.classList.remove("hidden");
      btn.classList.add("open");
      btn.setAttribute("aria-expanded", "true");
      icon.textContent = "✕";
    } else {
      popover.classList.add("hidden");
      backdrop.classList.add("hidden");
      btn.classList.remove("open");
      btn.setAttribute("aria-expanded", "false");
      icon.textContent = "✨";
    }
  }

  function openAiPromptModal(promptText) {
    $("#aiPromptTextarea").value = promptText;
    $("#aiPromptModal").classList.remove("hidden");
  }

  function closeAiPromptModal() {
    $("#aiPromptModal").classList.add("hidden");
  }

  // --- Web Crypto 인증 & AES-256-GCM 복호화 ---
  function base64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function bytesToBase64(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function bytesToHex(bytes) {
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  async function sha256Hex(bytes) {
    const hashBuf = await crypto.subtle.digest("SHA-256", bytes);
    return bytesToHex(new Uint8Array(hashBuf));
  }

  async function deriveRawKey(password) {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: base64ToBytes(AUTH_CONFIG.SALT_BASE64),
        iterations: AUTH_CONFIG.ITERATIONS,
        hash: "SHA-256"
      },
      keyMaterial,
      256
    );
    return new Uint8Array(bits);
  }

  async function verifyAndImportRawKey(rawBytes) {
    const hash = await sha256Hex(rawBytes);
    if (hash !== AUTH_CONFIG.KEY_HASH_HEX) return null;
    return crypto.subtle.importKey("raw", rawBytes, { name: "AES-GCM" }, false, ["decrypt"]);
  }

  async function decryptPackIfNeeded(obj) {
    if (!obj) return null;
    if (!obj.encrypted) return obj; // 평문 JSON도 호환 지원
    if (!state.aesKey) return null;
    try {
      const iv = base64ToBytes(obj.iv);
      const cipherBytes = base64ToBytes(obj.data);
      const plainBuf = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv },
        state.aesKey,
        cipherBytes
      );
      const text = new TextDecoder().decode(plainBuf);
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  async function tryRestoreSession() {
    const saved =
      localStorage.getItem(STORAGE_KEYS.AUTH_KEY) ||
      sessionStorage.getItem(STORAGE_KEYS.AUTH_KEY);
    if (!saved) return false;
    try {
      const rawBytes = base64ToBytes(saved);
      const key = await verifyAndImportRawKey(rawBytes);
      if (!key) {
        localStorage.removeItem(STORAGE_KEYS.AUTH_KEY);
        sessionStorage.removeItem(STORAGE_KEYS.AUTH_KEY);
        return false;
      }
      state.aesKey = key;
      return true;
    } catch {
      return false;
    }
  }

  function showAuthGate() {
    setAiFabOpen(false);
    $("#appShell").classList.add("hidden");
    $("#aiFabContainer").classList.add("hidden");
    $("#authGate").classList.remove("hidden");
    $("#authPasswordInput").value = "";
    $("#authErrorMsg").classList.add("hidden");
    setTimeout(() => $("#authPasswordInput").focus(), 60);
  }

  async function unlockApp() {
    $("#authGate").classList.add("hidden");
    $("#appShell").classList.remove("hidden");
    $("#aiFabContainer").classList.remove("hidden");
    recordDailyStreak();
    if (!state.appInitialized) {
      bindEvents();
      state.appInitialized = true;
    }
    await loadAllPacks();
    renderHeader();
    switchTab("home");

    // 최초 1회 로그인 시 사용법 튜토리얼 자동 표시
    if (!localStorage.getItem(STORAGE_KEYS.TUTORIAL_SEEN)) {
      setTimeout(() => openTutorialModal(), 250);
    }
  }

  function lockApp() {
    state.aesKey = null;
    state.packs = [];
    localStorage.removeItem(STORAGE_KEYS.AUTH_KEY);
    sessionStorage.removeItem(STORAGE_KEYS.AUTH_KEY);
    showAuthGate();
    showToast("화면이 잠겼어요 🔒");
  }

  function bindAuthEvents() {
    const form = $("#authForm");
    const input = $("#authPasswordInput");
    const eyeBtn = $("#togglePwVisBtn");
    const errEl = $("#authErrorMsg");
    const submitBtn = $("#authSubmitBtn");

    eyeBtn.addEventListener("click", () => {
      const isPw = input.type === "password";
      input.type = isPw ? "text" : "password";
      eyeBtn.textContent = isPw ? "🙈" : "👁️";
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const pw = input.value;
      if (!pw) return;

      errEl.classList.add("hidden");
      submitBtn.disabled = true;
      submitBtn.textContent = "보안 확인 중...";

      try {
        const rawBytes = await deriveRawKey(pw);
        const key = await verifyAndImportRawKey(rawBytes);
        if (!key) {
          errEl.textContent = "비밀번호가 일치하지 않아요. 대소문자와 특수기호를 확인해 주세요.";
          errEl.classList.remove("hidden");
          const card = $(".auth-card");
          card.classList.remove("shake");
          void card.offsetWidth;
          card.classList.add("shake");
          input.select();
          return;
        }

        state.aesKey = key;
        const b64Key = bytesToBase64(rawBytes);
        if ($("#authRememberChk").checked) {
          localStorage.setItem(STORAGE_KEYS.AUTH_KEY, b64Key);
          sessionStorage.removeItem(STORAGE_KEYS.AUTH_KEY);
        } else {
          sessionStorage.setItem(STORAGE_KEYS.AUTH_KEY, b64Key);
          localStorage.removeItem(STORAGE_KEYS.AUTH_KEY);
        }

        await unlockApp();
        showToast("잠금이 해제되었어요! 오늘도 화이팅 ✨");
      } catch {
        errEl.textContent = "보안 모듈을 실행할 수 없어요. HTTPS 또는 최신 브라우저로 접속해 주세요.";
        errEl.classList.remove("hidden");
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "잠금 해제 🔓";
      }
    });
  }

  // --- GitHub Pages data/ 폴더 자동 탐색 & JSON 로드 (AES-256-GCM 복호화) ---
  async function discoverJsonFiles() {
    const host = window.location.hostname;
    const pathParts = window.location.pathname.split("/").filter(Boolean);

    // 1) GitHub Pages (*.github.io) 환경이면 GitHub Contents API로 data/ 폴더의 모든 .json 파일 자동 탐색
    if (host.endsWith(".github.io")) {
      const owner = host.replace(/\.github\.io$/, "");
      const repo = pathParts.length > 0 ? pathParts[0] : `${owner}.github.io`;
      try {
        const apiRes = await fetch(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/data`,
          {
            headers: { Accept: "application/vnd.github.v3+json" },
            cache: "no-store"
          }
        );
        if (apiRes.ok) {
          const items = await apiRes.json();
          if (Array.isArray(items)) {
            const files = items
              .filter(
                (item) =>
                  item.type === "file" &&
                  item.name.endsWith(".json") &&
                  item.name !== "packs.json"
              )
              .map((item) => item.name);
            if (files.length > 0) return files;
          }
        }
      } catch {
        // API 실패(오프라인/레이트리밋 등) 시 아래 packs.json 폴백 사용
      }
    }

    // 2) 로컬 서버 또는 API 폴백: data/packs.json 목록 사용
    const manifestRes = await fetch("./data/packs.json", { cache: "no-store" });
    if (!manifestRes.ok) throw new Error("packs.json 로드 실패");
    const list = await manifestRes.json();
    return Array.isArray(list) ? list : [];
  }

  async function loadAllPacks() {
    let rawEnvelopes = [];
    try {
      const filenames = await discoverJsonFiles();
      const fetched = await Promise.all(
        filenames.map(async (name) => {
          try {
            const res = await fetch(`./data/${encodeURIComponent(name)}`, { cache: "no-store" });
            if (!res.ok) return null;
            return await res.json();
          } catch {
            return null;
          }
        })
      );
      rawEnvelopes = fetched.filter(Boolean);
      if (rawEnvelopes.length > 0) {
        // 오프라인 대비: 암호화된 상태 그대로 캐시 보관 (평문은 localStorage에 남기지 않음)
        localStorage.setItem(STORAGE_KEYS.CACHED_ENVELOPES, JSON.stringify(rawEnvelopes));
      } else {
        throw new Error("팩 파일 없음");
      }
    } catch {
      try {
        rawEnvelopes = JSON.parse(localStorage.getItem(STORAGE_KEYS.CACHED_ENVELOPES) || "[]");
      } catch {
        rawEnvelopes = [];
      }
    }

    const decrypted = await Promise.all(rawEnvelopes.map((env) => decryptPackIfNeeded(env)));
    state.packs = decrypted
      .filter((p) => p && p.id && p.title)
      .sort((a, b) => (a.level || 99) - (b.level || 99));

    if (
      state.selectedPackId !== "all" &&
      !state.packs.some((p) => p.id === state.selectedPackId)
    ) {
      state.selectedPackId = state.packs[0] ? state.packs[0].id : "all";
    }
  }

  function getActivePacks() {
    if (state.selectedPackId === "all") return state.packs;
    const found = state.packs.find((p) => p.id === state.selectedPackId);
    return found ? [found] : state.packs;
  }

  function getMergedData() {
    const active = getActivePacks();
    const mergeArr = (key) =>
      active.flatMap((pack) =>
        (pack[key] || []).map((item) => ({
          ...item,
          _packBadge: pack.badge || `Lv.${pack.level || ""}`,
          _packId: pack.id
        }))
      );

    return {
      flows: mergeArr("flows"),
      stakeholders: mergeArr("stakeholders"),
      documents: mergeArr("documents"),
      habits: mergeArr("habits"),
      terms: mergeArr("terms"),
      quizzes: mergeArr("quizzes"),
      checklists: mergeArr("checklists")
    };
  }

  // --- 헤더 & 테마 ---
  function initTheme() {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME) || "light";
    applyTheme(saved);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const sBtn = $("#settingsThemeToggleBtn");
    if (sBtn) sBtn.textContent = theme === "dark" ? "끄기 (라이트로)" : "켜기 (다크로)";
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
  }

  function renderHeader() {
    if (!state.packs.length) {
      $("#currentPackBadge").textContent = "안내";
      $("#currentPackTitle").textContent = "학습 데이터 불러오는 중...";
      return;
    }
    if (state.selectedPackId === "all") {
      $("#currentPackBadge").textContent = `전체 (${state.packs.length}단계)`;
      $("#currentPackTitle").textContent = "모든 단계 통합 학습";
    } else {
      const p = state.packs.find((x) => x.id === state.selectedPackId);
      $("#currentPackBadge").textContent = p ? p.badge : "학습";
      $("#currentPackTitle").textContent = p ? p.title : "실무 학습";
    }
  }

  // --- 탭 전환 ---
  function switchTab(tabName) {
    setAiFabOpen(false);
    state.activeTab = tabName;
    $$(".tab-view").forEach((el) => el.classList.toggle("active", el.dataset.view === tabName));
    $$(".nav-item").forEach((el) => el.classList.toggle("active", el.dataset.tab === tabName));
    window.scrollTo({ top: 0, behavior: "instant" });

    if (tabName === "home") renderHome();
    if (tabName === "flow") renderFlow();
    if (tabName === "search") renderSearch();
    if (tabName === "cards") renderCardsTab();
    if (tabName === "quiz") renderQuizTab();
  }

  // --- 1. 홈 탭 ---
  function pickDailyCard(terms) {
    if (!terms.length) {
      state.dailyCard = null;
      return;
    }
    const unmastered = terms.filter((t) => !state.mastered.has(t.id));
    const pool = unmastered.length ? unmastered : terms;
    const next = pool[Math.floor(Math.random() * pool.length)];
    state.dailyCard = next;
    state.dailyRevealed = false;
  }

  function renderHome() {
    const data = getMergedData();
    const totalTerms = data.terms.length;
    const masteredCount = data.terms.filter((t) => state.mastered.has(t.id)).length;
    const percent = totalTerms ? Math.round((masteredCount / totalTerms) * 100) : 0;

    const currentPack = state.packs.find((p) => p.id === state.selectedPackId);
    $("#streakPill").textContent = `🔥 ${state.streak.count || 1}일 연속 학습 중`;
    $("#homePackHeading").textContent =
      state.selectedPackId === "all"
        ? "전체 단계 통합 학습"
        : currentPack
          ? currentPack.title
          : "벤더사 영업·마케팅";

    $("#overallPercent").textContent = `${percent}%`;
    $("#statCards").textContent = `${masteredCount}/${totalTerms}`;
    const best = state.quizBest[state.selectedPackId];
    $("#statQuiz").textContent = best !== undefined ? `${best}점` : "-";
    $("#statTerms").textContent = `${totalTerms}개`;

    // 오늘의 1분 복습 카드
    if (!state.dailyCard || !data.terms.some((t) => t.id === state.dailyCard.id)) {
      pickDailyCard(data.terms);
    }
    renderDailyMiniCard();

    // 체크리스트
    const chkWrap = $("#homeChecklists");
    if (!data.checklists.length) {
      chkWrap.innerHTML = `<div class="empty-state">이 단계에는 등록된 체크리스트가 없어요.</div>`;
    } else {
      chkWrap.innerHTML = data.checklists
        .map(
          (list) => `
        <div class="checklist-card">
          <h3 class="checklist-title">${escapeHtml(list.title)}</h3>
          ${list.items
            .map((item, idx) => {
              const key = `${list.id}:${idx}`;
              const isChecked = state.checked.has(key);
              return `
              <label class="chk-item ${isChecked ? "checked" : ""}">
                <input type="checkbox" data-chk-key="${escapeHtml(key)}" ${isChecked ? "checked" : ""} />
                <span>${escapeHtml(item)}</span>
              </label>`;
            })
            .join("")}
        </div>`
        )
        .join("");

      chkWrap.querySelectorAll("input[type=checkbox]").forEach((cb) => {
        cb.addEventListener("change", (e) => {
          const key = e.target.dataset.chkKey;
          if (e.target.checked) state.checked.add(key);
          else state.checked.delete(key);
          saveState();
          e.target.closest(".chk-item").classList.toggle("checked", e.target.checked);
        });
      });
    }
  }

  function renderDailyMiniCard() {
    const el = $("#dailyMiniCard");
    if (!state.dailyCard) {
      el.innerHTML = `<div class="empty-state">수록된 용어 카드가 없어요.</div>`;
      return;
    }
    const c = state.dailyCard;
    el.innerHTML = `
      <div class="mini-fc-top">
        <span class="tag-badge">${escapeHtml(c.category)}</span>
        <span class="tag-badge accent">${escapeHtml(c._packBadge)}</span>
      </div>
      <div class="mini-fc-term">${escapeHtml(c.term)}</div>
      <p class="mini-fc-full">${escapeHtml(c.full)}</p>
      ${
        state.dailyRevealed
          ? `<div class="mini-fc-answer">
               <strong>${escapeHtml(c.short)}</strong>
               <p style="margin:6px 0 0;color:var(--text-sub);font-size:13px;">${escapeHtml(c.detail)}</p>
             </div>`
          : `<div class="mini-fc-hint">👆 탭해서 뜻 확인하기</div>`
      }
    `;
  }

  // --- 2. 흐름 학습 탭 ---
  function renderFlow() {
    const data = getMergedData();
    const wrap = $("#flowContent");
    const sub = state.flowSubtab;

    $$("#flowSubtabs .subtab").forEach((b) => b.classList.toggle("active", b.dataset.sub === sub));

    if (sub === "timeline") {
      const activePacks = getActivePacks().filter((p) => (p.flows || []).length > 0);
      if (!activePacks.length) {
        wrap.innerHTML = `<div class="empty-state">이 단계에는 등록된 업무 흐름이 없어요.</div>`;
        return;
      }

      wrap.innerHTML = activePacks
        .map((pack, packIdx) => {
          const badge = pack.badge || `Lv.${pack.level || ""}`;
          const sectionTitle = pack.flowTitle || pack.title;
          const cardsHtml = pack.flows
            .map(
              (f, idx) => `
            <article class="flow-card ${packIdx === 0 && idx === 0 ? "open" : ""}" data-flow-ref="${packIdx}:${idx}">
              <div class="flow-card-head">
                <div class="step-circle">${escapeHtml(f.step)}</div>
                <div class="flow-head-text">
                  <h3>${escapeHtml(f.title)}</h3>
                  <p>${escapeHtml(f.summary)}</p>
                </div>
                <span class="flow-chevron">▾</span>
              </div>
              <div class="flow-card-body">
                <div class="flow-meta-row">
                  <span class="tag-badge">${escapeHtml(badge)}</span>
                  <span class="tag-badge accent">👤 ${escapeHtml(f.who)}</span>
                  ${(f.docs || []).map((d) => `<span class="tag-badge">📄 ${escapeHtml(d)}</span>`).join("")}
                </div>
                <ul class="flow-actions-list">
                  ${(f.actions || []).map((a) => `<li>${escapeHtml(a)}</li>`).join("")}
                </ul>
                ${f.tip ? `<div class="tip-box">💡 <strong>실무 팁:</strong> ${escapeHtml(f.tip)}</div>` : ""}
                ${renderMemoBlock(`flow:${pack.id}:${f.step}`)}
              </div>
            </article>`
            )
            .join("");

          const lvClass = `lv-${((pack.level || packIdx + 1) - 1) % 6 + 1}`;
          return `
          <div class="flow-section-group ${lvClass}">
            <div class="flow-section-header">
              <div class="flow-section-left">
                <div><span class="flow-section-badge">${escapeHtml(badge)}</span></div>
                <h3 class="flow-section-title">${escapeHtml(sectionTitle)}</h3>
              </div>
              <span class="flow-section-count">총 ${pack.flows.length}단계</span>
            </div>
            <div class="flow-steps-wrap">
              ${cardsHtml}
            </div>
          </div>`;
        })
        .join("");

      if (activePacks[0] && activePacks[0].flows[0]) {
        state.lastFocusedFlow = {
          ...activePacks[0].flows[0],
          sectionTitle: activePacks[0].flowTitle || activePacks[0].title
        };
      }

      wrap.querySelectorAll(".flow-card-head").forEach((head) => {
        head.addEventListener("click", () => {
          const card = head.closest(".flow-card");
          const willOpen = !card.classList.contains("open");
          card.classList.toggle("open");
          if (willOpen && card.dataset.flowRef) {
            const [pIdx, fIdx] = card.dataset.flowRef.split(":").map(Number);
            const pack = activePacks[pIdx];
            const f = pack && pack.flows[fIdx];
            if (f) state.lastFocusedFlow = { ...f, sectionTitle: pack.flowTitle || pack.title };
          }
        });
      });
      bindMemoBlocks(wrap);
    } else if (sub === "docs") {
      if (!data.documents.length) {
        wrap.innerHTML = `<div class="empty-state">이 단계에는 등록된 서류 가이드가 없어요.<br/>(전체 단계 또는 Lv.1을 선택해 보세요!)</div>`;
        return;
      }
      state.lastFocusedDoc = data.documents[0];
      wrap.innerHTML = data.documents
        .map(
          (d, idx) => `
        <div class="info-card" data-doc-idx="${idx}" style="cursor:pointer;">
          <div class="info-card-head">
            <h3><span class="tag-badge" style="margin-right:6px;">${escapeHtml(d.code)}</span>${escapeHtml(d.name)}</h3>
          </div>
          <div class="flow-meta-row" style="margin:6px 0 8px;">
            <span class="tag-badge accent">${escapeHtml(d.direction)}</span>
            <span class="tag-badge">⏰ ${escapeHtml(d.when)}</span>
          </div>
          <p>${escapeHtml(d.desc)}</p>
        </div>`
        )
        .join("");

      wrap.querySelectorAll("[data-doc-idx]").forEach((card) => {
        card.addEventListener("click", () => {
          const doc = data.documents[Number(card.dataset.docIdx)];
          if (doc) state.lastFocusedDoc = doc;
        });
      });
    } else if (sub === "habits") {
      if (!data.habits.length) {
        wrap.innerHTML = `<div class="empty-state">이 단계에는 등록된 습관 가이드가 없어요.</div>`;
        return;
      }
      wrap.innerHTML = data.habits
        .map(
          (h) => `
        <div class="info-card">
          <div class="info-card-head">
            <h3>${escapeHtml(h.title)}</h3>
            <span class="habit-num">습관 ${escapeHtml(h.num)}</span>
          </div>
          <p>${escapeHtml(h.desc)}</p>
        </div>`
        )
        .join("");
    } else if (sub === "stakeholders") {
      if (!data.stakeholders.length) {
        wrap.innerHTML = `<div class="empty-state">이 단계에는 등록된 이해관계자 정보가 없어요.<br/>(전체 단계 또는 Lv.1을 선택해 보세요!)</div>`;
        return;
      }
      wrap.innerHTML = data.stakeholders
        .map(
          (s) => `
        <div class="info-card">
          <div class="info-card-head">
            <h3>${escapeHtml(s.emoji || "👤")} ${escapeHtml(s.role)}</h3>
          </div>
          <p><strong>🎯 가장 원하는 것:</strong> ${escapeHtml(s.want)}</p>
          <div class="tip-box" style="margin-top:10px;">💬 <strong>소통 팁:</strong> ${escapeHtml(s.tip)}</div>
        </div>`
        )
        .join("");
    }
  }

  // --- 3. 용어 검색 탭 ---
  function renderSearch() {
    const data = getMergedData();
    const categories = ["전체", ...new Set(data.terms.map((t) => t.category))];
    if (!categories.includes(state.searchCategory)) {
      state.searchCategory = "전체";
    }

    const chipWrap = $("#searchCategoryChips");
    chipWrap.innerHTML = categories
      .map(
        (cat) =>
          `<button class="chip ${state.searchCategory === cat ? "active" : ""}" data-cat="${escapeHtml(cat)}" type="button">${escapeHtml(cat)}</button>`
      )
      .join("");

    chipWrap.querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.searchCategory = btn.dataset.cat;
        renderSearch();
      });
    });

    const q = state.searchQuery.trim().toLowerCase();
    const filtered = data.terms.filter((t) => {
      const catOk = state.searchCategory === "전체" || t.category === state.searchCategory;
      if (!catOk) return false;
      if (!q) return true;
      const hay = `${t.term} ${t.full} ${t.short} ${t.detail} ${t.example} ${t.category}`.toLowerCase();
      return hay.includes(q);
    });

    $("#searchResultCount").textContent = q
      ? `‘${state.searchQuery}’ 검색 결과 ${filtered.length}건`
      : `총 ${filtered.length}개 용어`;

    const listEl = $("#searchResults");
    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state">검색 결과가 없어요 😅<br/>다른 키워드나 영문 약자로 검색해 보세요!</div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((t) => {
        const done = state.mastered.has(t.id);
        return `
        <article class="term-card" data-term-card-id="${escapeHtml(t.id)}">
          <div class="term-card-top">
            <div>
              <span class="tag-badge" style="margin-bottom:6px;">${escapeHtml(t.category)}</span>
              <span class="tag-badge accent" style="margin-left:4px;">${escapeHtml(t._packBadge)}</span>
              <h3 class="term-title">${escapeHtml(t.term)}</h3>
              <p class="term-full">${escapeHtml(t.full)}</p>
            </div>
            <button class="master-pill ${done ? "done" : ""}" data-term-id="${escapeHtml(t.id)}" type="button">
              ${done ? "✅ 암기됨" : "☆ 복습"}
            </button>
          </div>
          <p class="term-short">${escapeHtml(t.short)}</p>
          <p class="term-detail">${escapeHtml(t.detail)}</p>
          ${t.example ? `<p class="term-example">💬 ${escapeHtml(t.example)}</p>` : ""}
          ${renderMemoBlock(`term:${t.id}`)}
        </article>`;
      })
      .join("");

    listEl.querySelectorAll(".master-pill").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.termId;
        if (state.mastered.has(id)) state.mastered.delete(id);
        else {
          state.mastered.add(id);
          const termObj = filtered.find((x) => x.id === id);
          if (termObj) checkAndTriggerReward(termObj._packId);
        }
        recordDailyStreak();
        saveState();
        renderSearch();
      });
    });

    listEl.querySelectorAll(".term-card").forEach((card) => {
      card.addEventListener("click", () => {
        const term = filtered.find((x) => x.id === card.dataset.termCardId);
        if (term) state.lastFocusedTerm = term;
      });
    });
    bindMemoBlocks(listEl);
  }

  // --- 4. 플래시카드 탭 ---
  function buildCardDeck(keepIndex = false) {
    const data = getMergedData();
    let list = data.terms;
    if (state.cardFilter === "다시 볼 카드") {
      list = list.filter((t) => !state.mastered.has(t.id));
    } else if (state.cardFilter !== "전체") {
      list = list.filter((t) => t.category === state.cardFilter);
    }
    state.cardDeck = [...list];
    if (!keepIndex || state.cardIndex >= state.cardDeck.length) {
      state.cardIndex = 0;
    }
    state.cardFlipped = false;
  }

  function renderCardsTab() {
    const data = getMergedData();
    const filters = ["전체", "다시 볼 카드", ...new Set(data.terms.map((t) => t.category))];
    if (!filters.includes(state.cardFilter)) state.cardFilter = "전체";

    const chipWrap = $("#cardFilterChips");
    chipWrap.innerHTML = filters
      .map(
        (f) =>
          `<button class="chip ${state.cardFilter === f ? "active" : ""}" data-cf="${escapeHtml(f)}" type="button">${escapeHtml(f)}</button>`
      )
      .join("");

    chipWrap.querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.cardFilter = btn.dataset.cf;
        buildCardDeck(false);
        renderCardsTab();
      });
    });

    if (!state.cardDeck.length) buildCardDeck(false);
    renderCurrentCard();
  }

  function renderCurrentCard() {
    const stage = $("#flashcardStage");
    const actions = $("#flashcardActions");

    if (!state.cardDeck.length) {
      $("#cardCounter").textContent = "0 / 0";
      actions.classList.add("hidden");
      stage.innerHTML = `
        <div class="info-card" style="text-align:center;padding:48px 20px;">
          <div style="font-size:36px;margin-bottom:8px;">🎉</div>
          <h3>모두 외웠어요!</h3>
          <p>이 필터에 남아 있는 복습 카드가 없습니다.<br/>‘전체’ 필터로 다시 복습하거나 다음 단계로 넘어가 보세요!</p>
        </div>`;
      return;
    }

    actions.classList.remove("hidden");
    const c = state.cardDeck[state.cardIndex];
    const isMastered = state.mastered.has(c.id);
    $("#cardCounter").textContent = `${state.cardIndex + 1} / ${state.cardDeck.length}`;

    stage.innerHTML = `
      <div class="flip-card ${state.cardFlipped ? "flipped" : ""}" id="activeFlipCard">
        <div class="flip-face flip-front">
          <div class="mini-fc-top">
            <span class="tag-badge">${escapeHtml(c.category)}</span>
            <span class="tag-badge ${isMastered ? "" : "accent"}">${isMastered ? "✅ 외웠어요" : "복습 중"}</span>
          </div>
          <div class="fc-center">
            <h2 class="fc-term-big">${escapeHtml(c.term)}</h2>
            <p class="fc-full-big">${escapeHtml(c.full)}</p>
          </div>
          <div style="text-align:center;font-size:12.5px;color:var(--primary);font-weight:700;">
            👆 탭해서 뜻과 예시 보기
          </div>
        </div>
        <div class="flip-face flip-back">
          <div class="mini-fc-top">
            <span class="tag-badge">${escapeHtml(c.term)}</span>
            <span class="tag-badge accent">${escapeHtml(c._packBadge)}</span>
          </div>
          <div style="margin:auto 0;">
            <p class="fc-answer-short">${escapeHtml(c.short)}</p>
            <p class="fc-answer-detail">${escapeHtml(c.detail)}</p>
            ${c.example ? `<p class="term-example">💬 ${escapeHtml(c.example)}</p>` : ""}
          </div>
          <div style="text-align:center;font-size:12px;color:var(--text-sub);">
            아래 버튼으로 암기 여부를 체크하세요
          </div>
        </div>
      </div>`;

    $("#activeFlipCard").addEventListener("click", () => {
      state.cardFlipped = !state.cardFlipped;
      $("#activeFlipCard").classList.toggle("flipped", state.cardFlipped);
    });
  }

  // --- 5. 실전 퀴즈 탭 ---
  function renderQuizTab() {
    const data = getMergedData();
    const wrap = $("#quizContainer");

    if (!data.quizzes.length) {
      wrap.innerHTML = `<div class="empty-state">이 단계에는 등록된 퀴즈가 없어요.</div>`;
      return;
    }

    if (state.quiz.mode === "intro") {
      const best = state.quizBest[state.selectedPackId];
      const allQuizzes = state.packs.flatMap((p) => p.quizzes || []);
      const activeWrongQuizzes = allQuizzes.filter((q) => state.wrongNotes.has(q.id));
      const simListAll = window.VENDOR_TOOLS ? window.VENDOR_TOOLS.SIMULATIONS : [];
      const totalSimTurns = simListAll.reduce((acc, s) => acc + (s.turns || []).length, 0);

      wrap.innerHTML = `
        <div class="quiz-card" style="text-align:center;padding:24px 20px;">
          <div style="font-size:40px;margin-bottom:6px;">🎯</div>
          <h2 style="margin:0 0 6px;font-size:20px;">실전 상황 퀴즈</h2>
          <p style="margin:0 0 16px;font-size:13px;color:var(--text-sub);">
            출퇴근길 3분 투자! 실제 벤더사 영업·마케팅·서류 상황에서<br/>어떻게 대응해야 하는지 퀴즈로 익혀보세요.
          </p>
          <div class="stat-row" style="margin-bottom:18px;">
            <div class="stat-box" style="background:var(--surface-soft);color:var(--text);">
              <span class="stat-val">${data.quizzes.length}문제</span>
              <span class="stat-lbl" style="color:var(--text-sub);">출제 문항</span>
            </div>
            <div class="stat-box" style="background:var(--surface-soft);color:var(--text);">
              <span class="stat-val">${best !== undefined ? best + "점" : "-"}</span>
              <span class="stat-lbl" style="color:var(--text-sub);">최고 기록</span>
            </div>
            <div class="stat-box" style="background:var(--surface-soft);color:var(--text);">
              <span class="stat-val">${activeWrongQuizzes.length}문제</span>
              <span class="stat-lbl" style="color:var(--text-sub);">저장된 오답</span>
            </div>
          </div>
          ${
            data.quizzes.length > 10
              ? `<button class="primary-btn" id="startQuickQuizBtn" type="button">⚡ 10문제 빠르게 풀기 (출퇴근 추천)</button>
                 <button class="secondary-btn" id="startQuizBtn" type="button">전체 ${data.quizzes.length}문제 도전하기 🚀</button>`
              : `<button class="primary-btn" id="startQuizBtn" type="button">퀴즈 시작하기 🚀</button>`
          }
          ${
            activeWrongQuizzes.length > 0
              ? `<button class="secondary-btn" id="startWrongNoteBtn" type="button" style="border-color:var(--accent);color:var(--accent);">🧠 영구 오답 노트 복습 (${activeWrongQuizzes.length}문제)</button>`
              : ""
          }
          ${
            totalSimTurns > 0
              ? `<button class="secondary-btn" id="openSimListBtn" type="button" style="border-color:var(--primary);color:var(--primary);">🎭 카톡·메일 실전 상황극 (${totalSimTurns}상황)</button>`
              : ""
          }
        </div>`;

      if ($("#startQuickQuizBtn")) {
        $("#startQuickQuizBtn").addEventListener("click", () => {
          const picked = [...data.quizzes].sort(() => Math.random() - 0.5).slice(0, 10);
          startQuiz(picked, false);
        });
      }
      $("#startQuizBtn").addEventListener("click", () => startQuiz(data.quizzes, false));
      if ($("#startWrongNoteBtn")) {
        $("#startWrongNoteBtn").addEventListener("click", () => startQuiz(activeWrongQuizzes, true));
      }
      if ($("#openSimListBtn")) {
        $("#openSimListBtn").addEventListener("click", () => {
          state.quiz.mode = "simList";
          renderQuizTab();
        });
      }
      return;
    }

    if (state.quiz.mode === "simList") {
      const sims = window.VENDOR_TOOLS ? window.VENDOR_TOOLS.SIMULATIONS : [];
      const curPack = state.packs.find((p) => p.id === state.selectedPackId);
      const curLevel = curPack ? curPack.level : null;
      const ordered = [...sims].sort((a, b) => {
        if (a.level === curLevel) return -1;
        if (b.level === curLevel) return 1;
        return (a.level || 99) - (b.level || 99);
      });

      wrap.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <h2 style="margin:0;font-size:17px;font-weight:800;">🎭 카톡·메일 실전 상황극</h2>
          <button class="small-pill-btn" id="backToQuizIntroBtn" type="button">← 퀴즈로</button>
        </div>
        <p style="margin:0 0 12px;font-size:13px;color:var(--text-sub);">단계별 10가지 실제 업무 카톡·메일 상황! 헷갈리기 쉬운 함정 보기 속에서 프로의 답장을 골라보세요.</p>
        <div class="sim-list">
          ${ordered
            .map(
              (s) => `
            <div class="sim-card" style="cursor:default;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <div>
                  <span class="tag-badge accent">${escapeHtml(s.badge)}</span>
                  ${s.level === curLevel ? `<span class="tag-badge" style="margin-left:4px;">현재 학습 단계</span>` : ""}
                </div>
                <span style="font-size:11.5px;font-weight:800;color:var(--text-sub);">${s.turns.length}상황</span>
              </div>
              <h3 style="margin:8px 0 4px;font-size:15.5px;font-weight:800;">${escapeHtml(s.title)}</h3>
              <p style="margin:0 0 12px;font-size:12.5px;color:var(--text-sub);">${escapeHtml(s.desc)}</p>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <button class="small-pill-btn" data-sim-start="${escapeHtml(s.id)}:5" type="button" style="padding:9px 8px;background:var(--primary);color:#fff;border-color:var(--primary);">⚡ 5상황 빠르게</button>
                <button class="small-pill-btn" data-sim-start="${escapeHtml(s.id)}:all" type="button" style="padding:9px 8px;">전체 ${s.turns.length}상황 도전</button>
              </div>
            </div>`
            )
            .join("")}
        </div>`;

      $("#backToQuizIntroBtn").addEventListener("click", () => {
        state.quiz.mode = "intro";
        renderQuizTab();
      });
      wrap.querySelectorAll("[data-sim-start]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const [simId, countStr] = btn.dataset.simStart.split(":");
          const found = sims.find((x) => x.id === simId);
          if (!found) return;
          const limit = countStr === "all" ? found.turns.length : Number(countStr);
          startSimulation(found, limit);
        });
      });
      return;
    }

    if (state.quiz.mode === "simPlaying") {
      const sim = state.sim.activeSim;
      const turns = state.sim.activeTurns;
      const turn = turns[state.sim.turnIndex];
      const totalTurns = turns.length;
      const pct = Math.round(((state.sim.turnIndex + (state.sim.turnAnswered ? 1 : 0)) / totalTurns) * 100);
      const lastEntry = state.sim.turnAnswered ? state.sim.lastEntry : null;

      wrap.innerHTML = `
        <div class="quiz-card">
          <div class="quiz-progress-bar">
            <div class="quiz-progress-fill" style="width:${pct}%"></div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span class="tag-badge accent">${escapeHtml(sim.badge)}</span>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:12px;color:var(--text-sub);font-weight:800;">상황 ${state.sim.turnIndex + 1} / ${totalTurns}</span>
              <button class="small-pill-btn" id="exitSimBtn" type="button">목록</button>
            </div>
          </div>
          <h3 style="margin:0 0 2px;font-size:15.5px;font-weight:800;">${escapeHtml(sim.title)}</h3>

          <!-- 상대방 메시지 채팅 영역 -->
          <div class="sim-chat-log">
            <div class="chat-bubble incoming">
              <span class="chat-sender">${escapeHtml(turn.sender)}</span>
              <div>${escapeHtml(turn.msg)}</div>
            </div>
            ${
              lastEntry
                ? `<div class="chat-bubble outgoing">${escapeHtml(lastEntry.choice)}</div>
                   <div class="chat-bubble feedback ${lastEntry.good ? "" : "warn"}">
                     <strong>${lastEntry.good ? "✅ 프로의 완벽한 답장!" : "💡 실무 함정에 걸렸어요!"}</strong>
                     <div style="margin-top:4px;">${escapeHtml(lastEntry.feedback)}</div>
                   </div>`
                : ""
            }
          </div>

          <!-- 나의 답장 선택 영역 (채팅 영역과 명확히 분리) -->
          ${
            !state.sim.turnAnswered
              ? `<div class="sim-choice-panel">
                   <div class="sim-choice-heading">
                     <span>💬 나의 답장 선택하기</span>
                     <span style="font-size:11px;opacity:0.8;">가장 적절한 대응을 고르세요</span>
                   </div>
                   ${turn.shuffledOptions
                     .map(
                       (opt, idx) => `
                     <button class="sim-choice-btn" data-sim-opt="${idx}" type="button">
                       <span class="sim-choice-num">${idx + 1}</span>
                       <span>${escapeHtml(opt.text)}</span>
                     </button>`
                     )
                     .join("")}
                 </div>`
              : `<button class="primary-btn" id="nextSimTurnBtn" type="button">
                   ${state.sim.turnIndex + 1 < totalTurns ? "다음 상황으로 →" : "미션 결과 보기 🏆"}
                 </button>`
          }
        </div>`;

      $("#exitSimBtn").addEventListener("click", () => {
        state.quiz.mode = "simList";
        renderQuizTab();
      });

      if (!state.sim.turnAnswered) {
        wrap.querySelectorAll("[data-sim-opt]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const opt = turn.shuffledOptions[Number(btn.dataset.simOpt)];
            state.sim.totalScore += opt.score;
            if (opt.good) state.sim.goodCount += 1;
            state.sim.lastEntry = {
              choice: opt.text,
              good: opt.good,
              feedback: opt.feedback
            };
            state.sim.turnAnswered = true;
            recordDailyStreak();
            renderQuizTab();
          });
        });
      } else {
        $("#nextSimTurnBtn").addEventListener("click", () => {
          if (state.sim.turnIndex + 1 < totalTurns) {
            state.sim.turnIndex += 1;
            state.sim.turnAnswered = false;
            state.sim.lastEntry = null;
            window.scrollTo({ top: 0, behavior: "smooth" });
          } else {
            state.quiz.mode = "simResult";
          }
          renderQuizTab();
        });
      }
      return;
    }

    if (state.quiz.mode === "simResult") {
      const sim = state.sim.activeSim;
      const totalTurns = state.sim.activeTurns.length;
      const pct = Math.round((state.sim.totalScore / state.sim.maxScore) * 100);
      const rank =
        pct >= 90
          ? "🏆 3년차 에이스급 완벽 대처!"
          : pct >= 70
            ? "✨ 안정적인 실무 감각이에요!"
            : "🌱 좋은 실전 예행연습이었어요! 한 번 더 도전해 봐요!";

      wrap.innerHTML = `
        <div class="quiz-card" style="text-align:center;padding:26px 20px;">
          <div style="font-size:44px;margin-bottom:6px;">🎭</div>
          <span class="tag-badge accent">${escapeHtml(sim.badge)}</span>
          <h2 style="margin:10px 0 4px;font-size:26px;color:var(--primary);">${pct}점</h2>
          <p style="margin:0 0 6px;font-weight:700;">${totalTurns}상황 중 ${state.sim.goodCount}상황 완벽 대처</p>
          <p style="margin:0 0 18px;font-size:13.5px;color:var(--text-sub);">${rank}</p>
          <button class="primary-btn" id="replaySimBtn" type="button">같은 단계 다시 연습하기 🔁</button>
          <button class="secondary-btn" id="otherSimBtn" type="button">다른 단계 상황극 고르기</button>
          <button class="secondary-btn" id="simToQuizBtn" type="button">퀴즈 홈으로 돌아가기</button>
        </div>`;

      $("#replaySimBtn").addEventListener("click", () => startSimulation(sim, totalTurns));
      $("#otherSimBtn").addEventListener("click", () => {
        state.quiz.mode = "simList";
        renderQuizTab();
      });
      $("#simToQuizBtn").addEventListener("click", () => {
        state.quiz.mode = "intro";
        renderQuizTab();
      });
      return;
    }

    if (state.quiz.mode === "playing") {
      const q = state.quiz.questions[state.quiz.index];
      const total = state.quiz.questions.length;
      const pct = Math.round(((state.quiz.index + (state.quiz.answered ? 1 : 0)) / total) * 100);

      wrap.innerHTML = `
        <div class="quiz-card">
          <div class="quiz-progress-bar">
            <div class="quiz-progress-fill" style="width:${pct}%"></div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="tag-badge">${escapeHtml(q.category || "실무 퀴즈")}</span>
            <span style="font-size:12.5px;font-weight:800;color:var(--text-sub);">${state.quiz.index + 1} / ${total}</span>
          </div>
          <h3 class="quiz-q">${escapeHtml(q.question)}</h3>
          <div>
            ${q.options
              .map((opt, idx) => {
                let cls = "quiz-opt";
                if (state.quiz.answered) {
                  if (idx === q.answer) cls += " correct";
                  else if (idx === state.quiz.selectedOpt) cls += " wrong";
                }
                return `<button class="${cls}" data-opt="${idx}" type="button" ${state.quiz.answered ? "disabled" : ""}>${idx + 1}. ${escapeHtml(opt)}</button>`;
              })
              .join("")}
          </div>
          ${
            state.quiz.answered
              ? `<div class="quiz-explain">
                   <strong>${state.quiz.selectedOpt === q.answer ? "🎉 정답이에요!" : "💡 아쉬워요! 해설을 확인해 보세요"}</strong>
                   <p style="margin:6px 0 0;">${escapeHtml(q.explanation)}</p>
                 </div>
                 <button class="primary-btn" id="nextQuizBtn" type="button">
                   ${state.quiz.index + 1 < total ? "다음 문제 →" : "결과 보기 🏆"}
                 </button>`
              : ""
          }
        </div>`;

      if (!state.quiz.answered) {
        wrap.querySelectorAll(".quiz-opt").forEach((btn) => {
          btn.addEventListener("click", () => {
            const idx = Number(btn.dataset.opt);
            state.quiz.answered = true;
            state.quiz.selectedOpt = idx;
            recordDailyStreak();
            if (idx === q.answer) {
              state.quiz.score += 1;
              if (state.wrongNotes.has(q.id)) {
                state.wrongNotes.delete(q.id);
                saveState();
                if (state.quiz.isWrongNoteMode) {
                  showToast("오답 노트에서 1문제 정복했어요! ✅");
                }
              }
            } else {
              state.quiz.wrongList.push(q);
              state.wrongNotes.add(q.id);
              saveState();
            }
            renderQuizTab();
          });
        });
      } else {
        $("#nextQuizBtn").addEventListener("click", () => {
          if (state.quiz.index + 1 < total) {
            state.quiz.index += 1;
            state.quiz.answered = false;
            state.quiz.selectedOpt = null;
          } else {
            const finalScore = Math.round((state.quiz.score / total) * 100);
            if (!state.quiz.isWrongNoteMode) {
              const prevBest = state.quizBest[state.selectedPackId] || 0;
              if (finalScore > prevBest) {
                state.quizBest[state.selectedPackId] = finalScore;
                saveState();
              }
              if (total >= 10) {
                checkAndTriggerReward(state.selectedPackId, finalScore);
              }
            }
            state.quiz.mode = "result";
          }
          renderQuizTab();
        });
      }
      return;
    }

    if (state.quiz.mode === "result") {
      const total = state.quiz.questions.length;
      const finalScore = Math.round((state.quiz.score / total) * 100);
      const msg =
        finalScore >= 90
          ? "완벽해요! 이제 실무 흐름이 딱 잡혔어요 👏"
          : finalScore >= 70
            ? "아주 잘하고 있어요! 틀린 문제만 한 번 더 보면 완벽해요 ✨"
            : "처음이니까 당연해요! 해설을 보고 한 번 더 도전해 봐요 💪";

      wrap.innerHTML = `
        <div class="quiz-card" style="text-align:center;padding:28px 20px;">
          <div style="font-size:48px;margin-bottom:6px;">${finalScore >= 80 ? "🏆" : "🌱"}</div>
          <h2 style="margin:0 0 6px;font-size:28px;color:var(--primary);">${finalScore}점</h2>
          <p style="margin:0 0 8px;font-weight:700;">${total}문제 중 ${state.quiz.score}문제 정답</p>
          <p style="margin:0 0 20px;font-size:13.5px;color:var(--text-sub);">${msg}</p>
          ${
            state.quiz.wrongList.length
              ? `<button class="primary-btn" id="retryWrongBtn" type="button">틀린 ${state.quiz.wrongList.length}문제만 다시 풀기 🔁</button>`
              : ""
          }
          <button class="secondary-btn" id="restartQuizBtn" type="button">퀴즈 홈으로 돌아가기</button>
        </div>`;

      if ($("#retryWrongBtn")) {
        $("#retryWrongBtn").addEventListener("click", () => startQuiz([...state.quiz.wrongList], true));
      }
      $("#restartQuizBtn").addEventListener("click", () => {
        state.quiz.mode = "intro";
        renderQuizTab();
      });
    }
  }

  function startQuiz(questionPool, isWrongNoteMode = false) {
    const shuffled = [...questionPool].sort(() => Math.random() - 0.5);
    state.quiz = {
      mode: "playing",
      isWrongNoteMode,
      questions: shuffled,
      index: 0,
      score: 0,
      answered: false,
      selectedOpt: null,
      wrongList: []
    };
    renderQuizTab();
  }

  function startSimulation(simObj, limitCount) {
    const pickedTurns = [...simObj.turns]
      .sort(() => Math.random() - 0.5)
      .slice(0, limitCount)
      .map((t) => ({
        ...t,
        shuffledOptions: [...t.options].sort(() => Math.random() - 0.5)
      }));

    state.sim = {
      activeSim: simObj,
      activeTurns: pickedTurns,
      turnIndex: 0,
      totalScore: 0,
      goodCount: 0,
      maxScore: pickedTurns.length * 3,
      turnAnswered: false,
      lastEntry: null
    };
    state.quiz.mode = "simPlaying";
    renderQuizTab();
  }

  // --- ⚙️ 설정 · 🎓 튜토리얼 · 📅 스케줄러 · 🧮 계산기 모달 ---
  function openSettingsModal() {
    const curTheme = document.documentElement.getAttribute("data-theme") || "light";
    $("#settingsThemeToggleBtn").textContent = curTheme === "dark" ? "끄기 (라이트로)" : "켜기 (다크로)";
    renderRewardsBadgeList();
    $("#settingsModal").classList.remove("hidden");
  }

  function closeSettingsModal() {
    $("#settingsModal").classList.add("hidden");
  }

  function renderRewardsBadgeList() {
    const wrap = $("#rewardsBadgeList");
    const rewardsMap = (window.VENDOR_TOOLS && window.VENDOR_TOOLS.LEVEL_REWARDS) || {};
    wrap.innerHTML = state.packs
      .filter((p) => rewardsMap[p.level])
      .map((p) => {
        const unlocked = state.rewards.has(p.id);
        return `
          <div class="reward-badge-item ${unlocked ? "unlocked" : ""}" data-reward-pack="${escapeHtml(p.id)}">
            <div style="font-size:18px;margin-bottom:3px;">${unlocked ? "🏆" : "🔒"}</div>
            <strong>${escapeHtml(p.badge)}</strong>
            <div style="font-size:11px;color:var(--text-sub);margin-top:2px;">${unlocked ? "달성 완료! 탭해서 보기" : "카드 100% 또는 퀴즈 90점+"}</div>
          </div>`;
      })
      .join("");

    wrap.querySelectorAll(".reward-badge-item.unlocked").forEach((el) => {
      el.addEventListener("click", () => {
        closeSettingsModal();
        openRewardModal(el.dataset.rewardPack);
      });
    });
  }

  function openTutorialModal() {
    state.tutIndex = 0;
    renderTutorialSlide();
    $("#tutorialModal").classList.remove("hidden");
  }

  function closeTutorialModal(markSeen = true) {
    if (markSeen) localStorage.setItem(STORAGE_KEYS.TUTORIAL_SEEN, "1");
    $("#tutorialModal").classList.add("hidden");
  }

  function renderTutorialSlide() {
    const slides = (window.VENDOR_TOOLS && window.VENDOR_TOOLS.TUTORIAL_SLIDES) || [];
    if (!slides.length) return;
    const s = slides[state.tutIndex];
    $("#tutDots").innerHTML = slides
      .map((_, i) => `<span class="tut-dot ${i === state.tutIndex ? "active" : ""}"></span>`)
      .join("");
    $("#tutSlideBody").innerHTML = `
      <div class="tut-emoji">${s.emoji}</div>
      <h3 id="tutTitle">${s.title}</h3>
      <p>${s.body}</p>`;
    $("#tutPrevBtn").style.visibility = state.tutIndex === 0 ? "hidden" : "visible";
    $("#tutNextBtn").textContent = state.tutIndex === slides.length - 1 ? "시작하기 🚀" : "다음 →";
  }

  let lastRenderedSchedule = null;
  function openSchedulerModal() {
    const input = $("#schedulerDateInput");
    if (!input.value) {
      const def = new Date();
      def.setDate(def.getDate() + 21);
      input.value = `${def.getFullYear()}-${String(def.getMonth() + 1).padStart(2, "0")}-${String(def.getDate()).padStart(2, "0")}`;
    }
    renderScheduler();
    $("#schedulerModal").classList.remove("hidden");
  }

  function renderScheduler() {
    if (!window.VENDOR_TOOLS) return;
    const dateVal = $("#schedulerDateInput").value;
    if (!dateVal) return;
    $$("#schedulerTypeChips .chip").forEach((c) =>
      c.classList.toggle("active", c.dataset.stype === state.schedulerType)
    );
    const sched = window.VENDOR_TOOLS.computeSchedule(state.schedulerType, dateVal);
    lastRenderedSchedule = sched;
    $("#schedulerResult").innerHTML = sched.items
      .map(
        (item) => `
      <div class="sched-item ${item.status}">
        <div class="sched-date-col">
          <span class="sched-dday">${escapeHtml(item.dLabel)}</span>
          <span class="sched-date">${escapeHtml(item.dateLabel)}</span>
        </div>
        <div class="sched-txt">
          <h4>${item.status === "past" ? "⚠️ " : item.status === "today" ? "🔥 " : ""}${escapeHtml(item.title)}</h4>
          <p>${escapeHtml(item.detail)}</p>
        </div>
      </div>`
      )
      .join("");
  }

  function openCalcModal() {
    renderCalcTab();
    $("#calcModal").classList.remove("hidden");
  }

  function renderCalcTab() {
    $$("#calcSubtabs .subtab").forEach((b) =>
      b.classList.toggle("active", b.dataset.calc === state.calcTab)
    );
    if (window.VENDOR_TOOLS) {
      window.VENDOR_TOOLS.renderCalculator(state.calcTab, $("#calcBody"));
    }
  }

  // --- 학습 단계 모달 ---
  function openPackModal() {
    renderPackList();
    $("#packModal").classList.remove("hidden");
  }

  function closePackModal() {
    $("#packModal").classList.add("hidden");
  }

  function renderPackList() {
    const wrap = $("#packList");
    const totalTerms = state.packs.reduce((acc, p) => acc + (p.terms || []).length, 0);

    let html = `
      <div class="pack-option ${state.selectedPackId === "all" ? "selected" : ""}" data-pack-id="all">
        <div>
          <span class="tag-badge">통합</span>
          <div class="pack-opt-title">전체 단계 한 번에 보기 (${state.packs.length}단계)</div>
          <p class="pack-opt-sub">총 ${totalTerms}개 용어 · 모든 흐름 및 퀴즈 통합 검색/학습</p>
        </div>
        <span>${state.selectedPackId === "all" ? "✅" : ""}</span>
      </div>`;

    html += state.packs
      .map((p) => {
        const tCount = (p.terms || []).length;
        const mCount = (p.terms || []).filter((t) => state.mastered.has(t.id)).length;
        const pct = tCount ? Math.round((mCount / tCount) * 100) : 0;
        const selected = state.selectedPackId === p.id;
        return `
        <div class="pack-option ${selected ? "selected" : ""}" data-pack-id="${escapeHtml(p.id)}">
          <div style="flex:1;">
            <span class="tag-badge">${escapeHtml(p.badge || `Lv.${p.level || ""}`)}</span>
            <div class="pack-opt-title">${escapeHtml(p.title)}</div>
            <p class="pack-opt-sub">${escapeHtml(p.subtitle || "")} · 암기 ${pct}% (${mCount}/${tCount})</p>
          </div>
          <span>${selected ? "✅" : ""}</span>
        </div>`;
      })
      .join("");

    wrap.innerHTML = html;

    wrap.querySelectorAll(".pack-option").forEach((opt) => {
      opt.addEventListener("click", () => {
        state.selectedPackId = opt.dataset.packId;
        state.cardDeck = [];
        state.quiz.mode = "intro";
        state.dailyCard = null;
        saveState();
        renderHeader();
        closePackModal();
        switchTab(state.activeTab);
        showToast("학습 단계를 변경했어요 ✨");
      });
    });
  }

  // --- 이벤트 바인딩 ---
  function bindEvents() {
    $$(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    $$(".stat-box[data-goto]").forEach((box) => {
      box.addEventListener("click", () => switchTab(box.dataset.goto));
    });

    $("#settingsBtn").addEventListener("click", openSettingsModal);
    $("#closeSettingsModalBtn").addEventListener("click", closeSettingsModal);
    $("#settingsModal").addEventListener("click", (e) => {
      if (e.target.id === "settingsModal") closeSettingsModal();
    });

    $("#settingsThemeToggleBtn").addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      applyTheme(current === "dark" ? "light" : "dark");
    });

    $("#replayTutorialBtn").addEventListener("click", () => {
      closeSettingsModal();
      openTutorialModal();
    });

    $("#tutSkipBtn").addEventListener("click", () => closeTutorialModal(true));
    $("#tutPrevBtn").addEventListener("click", () => {
      if (state.tutIndex > 0) {
        state.tutIndex -= 1;
        renderTutorialSlide();
      }
    });
    $("#tutNextBtn").addEventListener("click", () => {
      const slides = (window.VENDOR_TOOLS && window.VENDOR_TOOLS.TUTORIAL_SLIDES) || [];
      if (state.tutIndex + 1 < slides.length) {
        state.tutIndex += 1;
        renderTutorialSlide();
      } else {
        closeTutorialModal(true);
      }
    });

    $("#closeRewardBtn").addEventListener("click", () => $("#rewardModal").classList.add("hidden"));
    $("#rewardModal").addEventListener("click", (e) => {
      if (e.target.id === "rewardModal") $("#rewardModal").classList.add("hidden");
    });

    // 실무 도구 모달 (역산 스케줄러 & 1초 계산기)
    $("#openSchedulerBtn").addEventListener("click", openSchedulerModal);
    $("#closeSchedulerBtn").addEventListener("click", () => $("#schedulerModal").classList.add("hidden"));
    $("#schedulerModal").addEventListener("click", (e) => {
      if (e.target.id === "schedulerModal") $("#schedulerModal").classList.add("hidden");
    });
    $$("#schedulerTypeChips .chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.schedulerType = btn.dataset.stype;
        renderScheduler();
      });
    });
    $("#schedulerDateInput").addEventListener("change", renderScheduler);
    $("#copyScheduleBtn").addEventListener("click", async () => {
      if (!lastRenderedSchedule) return;
      const lines = [
        `[${lastRenderedSchedule.name} — 목표일 ${lastRenderedSchedule.targetLabel}]`,
        ...lastRenderedSchedule.items.map((i) => `• ${i.dateLabel} (${i.dLabel}) ${i.title}: ${i.detail}`)
      ].join("\n");
      const ok = await copyText(lines);
      showToast(ok ? "역산 일정표를 복사했어요! 📋" : "복사에 실패했어요.");
    });

    $("#openCalcBtn").addEventListener("click", openCalcModal);
    $("#closeCalcBtn").addEventListener("click", () => $("#calcModal").classList.add("hidden"));
    $("#calcModal").addEventListener("click", (e) => {
      if (e.target.id === "calcModal") $("#calcModal").classList.add("hidden");
    });
    $$("#calcSubtabs .subtab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.calcTab = btn.dataset.calc;
        renderCalcTab();
      });
    });

    $("#lockAppBtn").addEventListener("click", () => {
      if (confirm("화면을 잠그고 로그아웃할까요?")) {
        lockApp();
      }
    });

    $("#dailyMiniCard").addEventListener("click", () => {
      state.dailyRevealed = !state.dailyRevealed;
      renderDailyMiniCard();
    });
    $("#refreshDailyCardBtn").addEventListener("click", () => {
      pickDailyCard(getMergedData().terms);
      renderDailyMiniCard();
    });

    $("#resetChecklistsBtn").addEventListener("click", () => {
      state.checked.clear();
      saveState();
      renderHome();
      showToast("체크리스트를 초기화했어요!");
    });

    $$("#flowSubtabs .subtab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.flowSubtab = btn.dataset.sub;
        renderFlow();
      });
    });

    const searchInput = $("#termSearchInput");
    const clearBtn = $("#clearSearchBtn");
    searchInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      state.lastFocusedTerm = null;
      clearBtn.classList.toggle("hidden", !state.searchQuery);
      renderSearch();
    });
    clearBtn.addEventListener("click", () => {
      state.searchQuery = "";
      searchInput.value = "";
      clearBtn.classList.add("hidden");
      renderSearch();
      searchInput.focus();
    });

    $("#shuffleCardsBtn").addEventListener("click", () => {
      state.cardDeck.sort(() => Math.random() - 0.5);
      state.cardIndex = 0;
      state.cardFlipped = false;
      renderCurrentCard();
      showToast("카드를 섞었어요 🔀");
    });

    $("#prevCardBtn").addEventListener("click", () => {
      if (!state.cardDeck.length) return;
      state.cardIndex = (state.cardIndex - 1 + state.cardDeck.length) % state.cardDeck.length;
      state.cardFlipped = false;
      renderCurrentCard();
    });

    $("#nextCardBtn").addEventListener("click", () => {
      if (!state.cardDeck.length) return;
      state.cardIndex = (state.cardIndex + 1) % state.cardDeck.length;
      state.cardFlipped = false;
      renderCurrentCard();
    });

    $("#markMasterBtn").addEventListener("click", () => {
      if (!state.cardDeck.length) return;
      const c = state.cardDeck[state.cardIndex];
      state.mastered.add(c.id);
      recordDailyStreak();
      saveState();
      checkAndTriggerReward(c._packId);
      showToast("외웠어요! 다음 카드로 넘어갑니다 ✅");
      if (state.cardFilter === "다시 볼 카드") {
        buildCardDeck(true);
      } else {
        state.cardIndex = (state.cardIndex + 1) % state.cardDeck.length;
        state.cardFlipped = false;
      }
      renderCurrentCard();
    });

    $("#markReviewBtn").addEventListener("click", () => {
      if (!state.cardDeck.length) return;
      const c = state.cardDeck[state.cardIndex];
      state.mastered.delete(c.id);
      saveState();
      showToast("복습 목록에 남겨두었어요 😅");
      state.cardIndex = (state.cardIndex + 1) % state.cardDeck.length;
      state.cardFlipped = false;
      renderCurrentCard();
    });

    $("#packSelectorBtn").addEventListener("click", openPackModal);
    $("#closePackModalBtn").addEventListener("click", closePackModal);
    $("#packModal").addEventListener("click", (e) => {
      if (e.target.id === "packModal") closePackModal();
    });

    $("#refreshPacksBtn").addEventListener("click", async () => {
      showToast("최신 학습 단계를 확인하고 있어요...");
      await loadAllPacks();
      state.cardDeck = [];
      state.dailyCard = null;
      renderHeader();
      renderPackList();
      switchTab(state.activeTab);
      showToast(`총 ${state.packs.length}개 단계를 불러왔어요 ✨`);
    });

    $("#resetAllProgressBtn").addEventListener("click", () => {
      if (!confirm("외운 카드, 체크리스트, 퀴즈 최고점, 오답 노트, 달성 배지 기록을 모두 초기화할까요?")) return;
      state.mastered.clear();
      state.checked.clear();
      state.quizBest = {};
      state.wrongNotes.clear();
      state.rewards.clear();
      state.streak = { count: 1, lastDate: getTodayKey(0) };
      saveState();
      renderRewardsBadgeList();
      closeSettingsModal();
      switchTab(state.activeTab);
      showToast("모든 학습 기록을 초기화했어요.");
    });

    $("#resetAllMemosBtn").addEventListener("click", () => {
      if (!confirm("작성해 둔 내 회사 메모를 모두 삭제할까요?")) return;
      state.memos = {};
      saveState();
      closeSettingsModal();
      switchTab(state.activeTab);
      showToast("내 회사 메모를 모두 삭제했어요.");
    });

    // 항상 떠있는 AI 플로팅 버튼 & 즉시 실행 팝오버 이벤트
    $("#aiFabBtn").addEventListener("click", () => setAiFabOpen(!state.aiFabOpen));
    $("#aiFabCloseBtn").addEventListener("click", () => setAiFabOpen(false));
    $("#aiFabBackdrop").addEventListener("click", () => setAiFabOpen(false));

    $("#fabCopyPromptBtn").addEventListener("click", async () => {
      const ctx = getCurrentScreenAiContext();
      const ok = await copyText(ctx.prompt);
      setAiFabOpen(false);
      showToast(ok ? `‘${ctx.label}’ 프롬프트 복사 완료! 📋` : "복사에 실패했어요.");
    });

    $("#fabOpenGptBtn").addEventListener("click", () => {
      const ctx = getCurrentScreenAiContext();
      copyText(ctx.prompt);
      setAiFabOpen(false);
      window.open(`https://chatgpt.com/?q=${encodeURIComponent(ctx.prompt)}`, "_blank", "noopener");
      showToast("프롬프트 복사 완료! ChatGPT를 열었어요 💬");
    });

    $("#fabOpenGeminiBtn").addEventListener("click", () => {
      const ctx = getCurrentScreenAiContext();
      copyText(ctx.prompt);
      setAiFabOpen(false);
      window.open("https://gemini.google.com/app", "_blank", "noopener");
      showToast("프롬프트 복사 완료! Gemini에 바로 붙여넣기 하세요 ✨");
    });

    $("#fabEditPromptBtn").addEventListener("click", () => {
      const ctx = getCurrentScreenAiContext();
      setAiFabOpen(false);
      openAiPromptModal(ctx.prompt);
    });

    // AI 프롬프트 수정 모달 이벤트
    $("#closeAiModalBtn").addEventListener("click", closeAiPromptModal);
    $("#aiPromptModal").addEventListener("click", (e) => {
      if (e.target.id === "aiPromptModal") closeAiPromptModal();
    });

    $("#copyAiPromptBtn").addEventListener("click", async () => {
      const text = $("#aiPromptTextarea").value;
      const ok = await copyText(text);
      showToast(ok ? "질문 프롬프트를 복사했어요! AI 앱에 붙여넣기 하세요 📋" : "복사에 실패했어요.");
    });

    $("#openChatGptBtn").addEventListener("click", () => {
      const text = $("#aiPromptTextarea").value;
      copyText(text);
      window.open(`https://chatgpt.com/?q=${encodeURIComponent(text)}`, "_blank", "noopener");
      showToast("프롬프트 복사 완료! ChatGPT를 열었어요 💬");
    });

    $("#openGeminiBtn").addEventListener("click", () => {
      const text = $("#aiPromptTextarea").value;
      copyText(text);
      window.open("https://gemini.google.com/app", "_blank", "noopener");
      showToast("프롬프트 복사 완료! Gemini에 바로 붙여넣기 하세요 ✨");
    });
  }

  // --- 초기화 & PWA Service Worker 등록 ---
  async function init() {
    initTheme();
    bindAuthEvents();

    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }

    const restored = await tryRestoreSession();
    if (restored) {
      await unlockApp();
    } else {
      showAuthGate();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
