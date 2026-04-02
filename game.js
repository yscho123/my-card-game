(function () {
  "use strict";

  const EMOJIS = ["🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼"];

  const boardEl = document.getElementById("board");
  if (!boardEl) return;
  const statTimeEl = document.getElementById("stat-time");
  const statMovesEl = document.getElementById("stat-moves");
  const btnNewGame = document.getElementById("btn-new-game");
  const chips = document.querySelectorAll(".difficulty .chip");
  const winModal = document.getElementById("win-modal");
  const winModalBackdrop = document.getElementById("win-modal-backdrop");
  const winTimeEl = document.getElementById("win-time");
  const winMovesEl = document.getElementById("win-moves");
  const scoreForm = document.getElementById("score-form");
  const playerNameInput = document.getElementById("player-name");
  const scoreErrorEl = document.getElementById("score-error");
  const btnSkipScore = document.getElementById("btn-skip-score");
  const btnPlayAgain = document.getElementById("btn-play-again");
  const leaderboardListEl = document.getElementById("leaderboard-list");
  const leaderboardStatusEl = document.getElementById("leaderboard-status");
  const winLocalMsgEl = document.getElementById("win-local-msg");

  const FLIP_BACK_MS = 750;

  let pairCount = 4;
  let values = [];
  let matched = new Set();
  let flipped = [];
  let lock = false;
  let moves = 0;
  let startedAt = null;
  let timerId = null;
  let lastResult = { elapsedMs: 0, moves: 0 };

  let supabaseClient = null;

  function initSupabase() {
    const url = (window.SUPABASE_URL || "").trim();
    const key = (window.SUPABASE_ANON_KEY || "").trim();
    const lib = window.supabase;
    if (!url || !key || !lib || typeof lib.createClient !== "function") {
      supabaseClient = null;
      return null;
    }
    try {
      supabaseClient = lib.createClient(url, key);
      return supabaseClient;
    } catch {
      supabaseClient = null;
      return null;
    }
  }

  function formatTime(ms) {
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ":" + String(r).padStart(2, "0");
  }

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    startedAt = Date.now();
    statTimeEl.textContent = "0:00";
    timerId = setInterval(function () {
      statTimeEl.textContent = formatTime(Date.now() - startedAt);
    }, 250);
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function buildDeck(nPairs) {
    const picked = EMOJIS.slice(0, nPairs);
    return shuffle(picked.concat(picked));
  }

  function setBoardDataset() {
    boardEl.dataset.pairs = String(pairCount);
  }

  function renderBoard() {
    boardEl.replaceChildren();
    values.forEach(function (emoji, index) {
      const el = document.createElement("div");
      el.className = "card";
      el.dataset.index = String(index);
      el.setAttribute("role", "button");
      el.tabIndex = 0;
      el.setAttribute("aria-disabled", "false");
      el.setAttribute("aria-label", "카드 뒤집기");
      el.innerHTML =
        '<span class="card-inner">' +
        '<span class="card-face card-back" aria-hidden="true">?</span>' +
        '<span class="card-face card-front" aria-hidden="true">' +
        emoji +
        "</span></span>";
      el.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onCardClick(index);
        }
      });
      boardEl.appendChild(el);
    });
  }

  function elementFromEventTarget(target) {
    if (!target) return null;
    if (target.nodeType === 1) return target;
    return target.parentElement || null;
  }

  function cardIndexFromEventTarget(target) {
    var el = elementFromEventTarget(target);
    var card = el && el.closest ? el.closest(".card") : null;
    if (!card || !boardEl.contains(card)) return null;
    var idx = parseInt(card.getAttribute("data-index"), 10);
    return Number.isNaN(idx) ? null : idx;
  }

  function updateCardState(index) {
    const el = boardEl.querySelector('.card[data-index="' + index + '"]');
    if (!el) return;
    el.classList.toggle("is-flipped", flipped.includes(index) || matched.has(index));
    el.classList.toggle("is-matched", matched.has(index));
    var disabled = matched.has(index) || lock;
    el.tabIndex = disabled ? -1 : 0;
    el.setAttribute("aria-disabled", disabled ? "true" : "false");
  }

  function refreshAllCards() {
    for (let i = 0; i < values.length; i++) {
      updateCardState(i);
    }
  }

  function resetGameState() {
    matched = new Set();
    flipped = [];
    lock = false;
    moves = 0;
    startedAt = null;
    stopTimer();
    statMovesEl.textContent = "0";
    statTimeEl.textContent = "0:00";
  }

  function startNewGame() {
    resetGameState();
    values = buildDeck(pairCount);
    setBoardDataset();
    renderBoard();
    refreshLeaderboard();
  }

  function onCardClick(index) {
    if (lock || matched.has(index) || flipped.includes(index)) return;
    if (flipped.length >= 2) return;

    if (!startedAt) {
      startTimer();
    }

    flipped.push(index);
    updateCardState(index);

    if (flipped.length < 2) return;

    moves += 1;
    statMovesEl.textContent = String(moves);
    lock = true;

    const a = flipped[0];
    const b = flipped[1];
    const isMatch = values[a] === values[b];

    if (isMatch) {
      matched.add(a);
      matched.add(b);
      flipped = [];
      lock = false;
      refreshAllCards();
      if (matched.size === values.length) {
        onWin();
      }
      return;
    }

    var shakeA = boardEl.querySelector('.card[data-index="' + a + '"]');
    var shakeB = boardEl.querySelector('.card[data-index="' + b + '"]');
    if (shakeA) shakeA.classList.add("is-shake");
    if (shakeB) shakeB.classList.add("is-shake");

    window.setTimeout(function () {
      flipped.forEach(function (i) {
        const cardEl = boardEl.querySelector('.card[data-index="' + i + '"]');
        if (cardEl) {
          cardEl.classList.remove("is-flipped", "is-shake");
        }
      });
      flipped = [];
      lock = false;
      refreshAllCards();
    }, FLIP_BACK_MS);
  }

  function openWinModal() {
    const elapsed = startedAt ? Date.now() - startedAt : 0;
    lastResult = { elapsedMs: elapsed, moves: moves };
    winTimeEl.textContent = formatTime(elapsed);
    winMovesEl.textContent = String(moves);
    playerNameInput.value = "";
    scoreErrorEl.hidden = true;
    scoreErrorEl.textContent = "";
    winModal.hidden = false;
    const client = supabaseClient || initSupabase();
    if (!client) {
      winLocalMsgEl.hidden = false;
      scoreForm.hidden = true;
      btnSkipScore.hidden = true;
    } else {
      winLocalMsgEl.hidden = true;
      scoreForm.hidden = false;
      btnSkipScore.hidden = false;
    }
    playerNameInput.focus();
  }

  function closeWinModal() {
    winModal.hidden = true;
  }

  function onWin() {
    stopTimer();
    refreshAllCards();
    openWinModal();
  }

  async function submitScore(name) {
    const client = supabaseClient || initSupabase();
    if (!client) throw new Error("Supabase가 설정되지 않았습니다.");
    const trimmed = name.trim();
    if (!trimmed) throw new Error("이름을 입력해 주세요.");

    const { error } = await client.from("leaderboard").insert({
      player_name: trimmed,
      moves: lastResult.moves,
      elapsed_ms: lastResult.elapsedMs,
      pair_count: pairCount,
    });

    if (error) throw error;
  }

  async function refreshLeaderboard() {
    try {
      const client = supabaseClient || initSupabase();
      if (!client) {
        leaderboardStatusEl.textContent =
          "config.js에 Supabase URL·Publishable key를 넣으면 이 난이도 기준 상위 기록이 표시됩니다.";
        leaderboardListEl.innerHTML =
          '<li class="leaderboard-empty">연결되지 않음 · 로컬에서만 플레이 중</li>';
        return;
      }

      leaderboardStatusEl.textContent =
        "난이도 " + pairCount + "쌍 기준 · 이동 횟수 적은 순, 같은 횟수면 시간이 짧은 순";

      const { data, error } = await client
        .from("leaderboard")
        .select("player_name, moves, elapsed_ms")
        .eq("pair_count", pairCount)
        .order("moves", { ascending: true })
        .order("elapsed_ms", { ascending: true })
        .limit(10);

      if (error) {
        leaderboardListEl.innerHTML =
          '<li class="leaderboard-empty">불러오기 실패: ' +
          escapeHtml(error.message) +
          "</li>";
        return;
      }

      if (!data || data.length === 0) {
        leaderboardListEl.innerHTML =
          '<li class="leaderboard-empty">아직 기록이 없습니다. 한 판 끝내고 남겨 보세요!</li>';
        return;
      }

      leaderboardListEl.innerHTML = "";
      data.forEach(function (row) {
        const li = document.createElement("li");
        li.innerHTML =
          '<span class="lb-name">' +
          escapeHtml(row.player_name) +
          '</span><span class="lb-meta">' +
          escapeHtml(String(row.moves)) +
          "회 · " +
          escapeHtml(formatTime(row.elapsed_ms)) +
          "</span>";
        leaderboardListEl.appendChild(li);
      });
    } catch (err) {
      leaderboardListEl.innerHTML =
        '<li class="leaderboard-empty">불러오기 오류: ' +
        escapeHtml(err && err.message ? err.message : String(err)) +
        "</li>";
    }
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  scoreForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    scoreErrorEl.hidden = true;
    const btn = document.getElementById("btn-submit-score");
    btn.disabled = true;
    try {
      await submitScore(playerNameInput.value);
      closeWinModal();
      await refreshLeaderboard();
    } catch (err) {
      scoreErrorEl.textContent = err.message || "저장에 실패했습니다.";
      scoreErrorEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  btnSkipScore.addEventListener("click", function () {
    closeWinModal();
  });

  btnPlayAgain.addEventListener("click", function () {
    closeWinModal();
    startNewGame();
  });

  winModalBackdrop.addEventListener("click", closeWinModal);

  btnNewGame.addEventListener("click", startNewGame);

  boardEl.addEventListener("click", function (e) {
    var idx = cardIndexFromEventTarget(e.target);
    if (idx !== null) onCardClick(idx);
  });

  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      const n = parseInt(chip.dataset.pairs, 10);
      if (n === pairCount) return;
      pairCount = n;
      chips.forEach(function (c) {
        const on = c === chip;
        c.classList.toggle("is-active", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
      if (!winModal.hidden) closeWinModal();
      startNewGame();
    });
  });

  initSupabase();
  startNewGame();
})();
