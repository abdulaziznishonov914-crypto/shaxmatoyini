// ==========================================
// SHAXMAT 8x8 O'YIN MANTIQI
// ==========================================

const BOARD_SIZE = 8;

const PIECE_GLYPHS = {
  white: { k: "♔", q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
  black: { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" }
};

const PIECE_NAMES_UZ = {
  k: "Shoh",
  q: "Farzin",
  r: "Rux",
  b: "Fil",
  n: "Ot",
  p: "Piyoda"
};

const PIECE_VALUES = {
  p: 10,
  n: 30,
  b: 32,
  r: 50,
  q: 90,
  k: 1000
};

const state = {
  board: [],
  turn: "white",
  mode: "pvp", // 'pvp' yoki 'ai'
  selected: null, // { r, c }
  validMoves: [],
  enPassantTarget: null, // { r, c } — urib o'tiladigan katak
  castlingRights: {
    whiteKingMoved: false,
    whiteRookKingSideMoved: false,
    whiteRookQueenSideMoved: false,
    blackKingMoved: false,
    blackRookKingSideMoved: false,
    blackRookQueenSideMoved: false
  },
  capturedByWhite: [],
  capturedByBlack: [],
  history: [],
  soundEnabled: true,
  isGameOver: false,
  aiTimer: null
};

let audioCtx = null;
function playTone(freq, duration = 0.09, type = "triangle", volume = 0.08) {
  if (!state.soundEnabled) return;
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  } catch (_) {}
}

const boardEl = document.getElementById("board");
const turnDotEl = document.getElementById("turnDot");
const turnTextEl = document.getElementById("turnText");
const ruleHintEl = document.getElementById("ruleHint");
const whiteCapturedCountEl = document.getElementById("whiteCapturedCount");
const blackCapturedCountEl = document.getElementById("blackCapturedCount");
const whiteStatusTextEl = document.getElementById("whiteStatusText");
const blackStatusTextEl = document.getElementById("blackStatusText");
const whiteCapturedListEl = document.getElementById("whiteCapturedList");
const blackCapturedListEl = document.getElementById("blackCapturedList");
const blackLabelEl = document.getElementById("blackLabel");
const moveCountBadgeEl = document.getElementById("moveCountBadge");
const moveHistoryEl = document.getElementById("moveHistory");

const modePvpBtn = document.getElementById("modePvpBtn");
const modeAiBtn = document.getElementById("modeAiBtn");
const soundBtn = document.getElementById("soundBtn");
const restartBtn = document.getElementById("restartBtn");

const gameOverModalEl = document.getElementById("gameOverModal");
const modalIconEl = document.getElementById("modalIcon");
const modalTitleEl = document.getElementById("modalTitle");
const modalMessageEl = document.getElementById("modalMessage");
const modalRestartBtn = document.getElementById("modalRestartBtn");

function createInitialBoard() {
  const backRank = ["r", "n", "b", "q", "k", "b", "n", "r"];
  const grid = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));

  for (let c = 0; c < BOARD_SIZE; c++) {
    grid[0][c] = { color: "black", type: backRank[c] };
    grid[1][c] = { color: "black", type: "p" };
    grid[6][c] = { color: "white", type: "p" };
    grid[7][c] = { color: "white", type: backRank[c] };
  }
  return grid;
}

function cloneBoard(board) {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function inBounds(r, c) {
  return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

function formatCoord(r, c) {
  return `${String.fromCharCode(97 + c)}${BOARD_SIZE - r}`;
}

function findKingPos(board, color) {
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === "k") {
        return { r, c };
      }
    }
  }
  return null;
}

// Berilgan katakka raqib rangidagi donalar hujum qilyaptimi
function isSquareAttacked(board, targetR, targetC, byColor) {
  // Piyoda hujumi
  const pawnDir = byColor === "white" ? -1 : 1;
  // Piyoda targetR ga hujum qilish uchun targetR - pawnDir qatorida turgan bo'lishi kerak
  const pRow = targetR - pawnDir;
  for (const dc of [-1, 1]) {
    const pCol = targetC + dc;
    if (inBounds(pRow, pCol)) {
      const p = board[pRow][pCol];
      if (p && p.color === byColor && p.type === "p") {
        return true;
      }
    }
  }

  // Ot hujumi
  const knightJumps = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1]
  ];
  for (const [dr, dc] of knightJumps) {
    const nr = targetR + dr;
    const nc = targetC + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.type === "n") {
        return true;
      }
    }
  }

  // Shoh hujumi (1 katak atrofida)
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = targetR + dr;
      const kc = targetC + dc;
      if (inBounds(kr, kc)) {
        const p = board[kr][kc];
        if (p && p.color === byColor && p.type === "k") {
          return true;
        }
      }
    }
  }

  // Diagonal hujumlar (Fil va Farzin)
  const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diagDirs) {
    let curR = targetR + dr;
    let curC = targetC + dc;
    while (inBounds(curR, curC)) {
      const p = board[curR][curC];
      if (p) {
        if (p.color === byColor && (p.type === "b" || p.type === "q")) {
          return true;
        }
        break;
      }
      curR += dr;
      curC += dc;
    }
  }

  // To'g'ri chiziq hujumlari (Rux va Farzin)
  const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of orthoDirs) {
    let curR = targetR + dr;
    let curC = targetC + dc;
    while (inBounds(curR, curC)) {
      const p = board[curR][curC];
      if (p) {
        if (p.color === byColor && (p.type === "r" || p.type === "q")) {
          return true;
        }
        break;
      }
      curR += dr;
      curC += dc;
    }
  }

  return false;
}

function isKingInCheck(board, color) {
  const kingPos = findKingPos(board, color);
  if (!kingPos) return false;
  const enemyColor = color === "white" ? "black" : "white";
  return isSquareAttacked(board, kingPos.r, kingPos.c, enemyColor);
}

// Xavfsizlikni tekshirmasdan xom (pseudo-legal) yurishlarni hosil qilish
function getPseudoMovesForPiece(board, r, c, castlingRights, enPassantTarget) {
  const piece = board[r][c];
  if (!piece) return [];
  const moves = [];
  const enemyColor = piece.color === "white" ? "black" : "white";

  if (piece.type === "p") {
    const dir = piece.color === "white" ? -1 : 1;
    const startRow = piece.color === "white" ? 6 : 1;

    // 1 katak oldinga
    const nr1 = r + dir;
    if (inBounds(nr1, c) && !board[nr1][c]) {
      moves.push({ r: nr1, c, capture: null, isEnPassant: false, castle: null });

      // Boshlang'ich qatordan 2 katak oldinga
      const nr2 = r + dir * 2;
      if (r === startRow && inBounds(nr2, c) && !board[nr2][c]) {
        moves.push({
          r: nr2,
          c,
          capture: null,
          isEnPassant: false,
          castle: null,
          setsEnPassant: { r: nr1, c }
        });
      }
    }

    // Diagonal urish
    for (const dc of [-1, 1]) {
      const nc = c + dc;
      if (inBounds(nr1, nc)) {
        const target = board[nr1][nc];
        if (target && target.color === enemyColor) {
          moves.push({ r: nr1, c: nc, capture: { r: nr1, c: nc }, isEnPassant: false, castle: null });
        } else if (enPassantTarget && enPassantTarget.r === nr1 && enPassantTarget.c === nc) {
          const capPawnPos = { r, c: nc };
          if (board[capPawnPos.r][capPawnPos.c] && board[capPawnPos.r][capPawnPos.c].color === enemyColor) {
            moves.push({ r: nr1, c: nc, capture: capPawnPos, isEnPassant: true, castle: null });
          }
        }
      }
    }
  } else if (piece.type === "n") {
    const jumps = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1]
    ];
    for (const [dr, dc] of jumps) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      const target = board[nr][nc];
      if (!target) {
        moves.push({ r: nr, c: nc, capture: null, isEnPassant: false, castle: null });
      } else if (target.color === enemyColor) {
        moves.push({ r: nr, c: nc, capture: { r: nr, c: nc }, isEnPassant: false, castle: null });
      }
    }
  } else if (piece.type === "b" || piece.type === "r" || piece.type === "q") {
    const dirs = [];
    if (piece.type === "b" || piece.type === "q") {
      dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    }
    if (piece.type === "r" || piece.type === "q") {
      dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    }

    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const target = board[nr][nc];
        if (!target) {
          moves.push({ r: nr, c: nc, capture: null, isEnPassant: false, castle: null });
        } else {
          if (target.color === enemyColor) {
            moves.push({ r: nr, c: nc, capture: { r: nr, c: nc }, isEnPassant: false, castle: null });
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  } else if (piece.type === "k") {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const target = board[nr][nc];
        if (!target) {
          moves.push({ r: nr, c: nc, capture: null, isEnPassant: false, castle: null });
        } else if (target.color === enemyColor) {
          moves.push({ r: nr, c: nc, capture: { r: nr, c: nc }, isEnPassant: false, castle: null });
        }
      }
    }

    // Rokirovka
    const homeRow = piece.color === "white" ? 7 : 0;
    if (r === homeRow && c === 4 && !isSquareAttacked(board, r, c, enemyColor)) {
      const kingMoved = piece.color === "white" ? castlingRights.whiteKingMoved : castlingRights.blackKingMoved;
      const ksMoved = piece.color === "white" ? castlingRights.whiteRookKingSideMoved : castlingRights.blackRookKingSideMoved;
      const qsMoved = piece.color === "white" ? castlingRights.whiteRookQueenSideMoved : castlingRights.blackRookQueenSideMoved;

      if (!kingMoved) {
        // Qirollik (o'ng) tomon rokirovka: g-ustun (col 6), rux h-ustunda (col 7)
        const ksRook = board[homeRow][7];
        if (
          !ksMoved &&
          ksRook &&
          ksRook.color === piece.color &&
          ksRook.type === "r" &&
          !board[homeRow][5] &&
          !board[homeRow][6] &&
          !isSquareAttacked(board, homeRow, 5, enemyColor) &&
          !isSquareAttacked(board, homeRow, 6, enemyColor)
        ) {
          moves.push({
            r: homeRow,
            c: 6,
            capture: null,
            isEnPassant: false,
            castle: { side: "king", rookFrom: { r: homeRow, c: 7 }, rookTo: { r: homeRow, c: 5 } }
          });
        }

        // Farzin (chap) tomon rokirovka: c-ustun (col 2), rux a-ustunda (col 0)
        const qsRook = board[homeRow][0];
        if (
          !qsMoved &&
          qsRook &&
          qsRook.color === piece.color &&
          qsRook.type === "r" &&
          !board[homeRow][1] &&
          !board[homeRow][2] &&
          !board[homeRow][3] &&
          !isSquareAttacked(board, homeRow, 3, enemyColor) &&
          !isSquareAttacked(board, homeRow, 2, enemyColor)
        ) {
          moves.push({
            r: homeRow,
            c: 2,
            capture: null,
            isEnPassant: false,
            castle: { side: "queen", rookFrom: { r: homeRow, c: 0 }, rookTo: { r: homeRow, c: 3 } }
          });
        }
      }
    }
  }

  return moves;
}

function simulateMove(board, from, move, castlingRights) {
  const nextBoard = cloneBoard(board);
  const nextCastling = { ...castlingRights };
  const piece = nextBoard[from.r][from.c];
  nextBoard[from.r][from.c] = null;

  if (move.capture) {
    nextBoard[move.capture.r][move.capture.c] = null;
  }

  if (move.castle) {
    const rook = nextBoard[move.castle.rookFrom.r][move.castle.rookFrom.c];
    nextBoard[move.castle.rookFrom.r][move.castle.rookFrom.c] = null;
    nextBoard[move.castle.rookTo.r][move.castle.rookTo.c] = rook;
  }

  let finalType = piece.type;
  if (piece.type === "p" && ((piece.color === "white" && move.r === 0) || (piece.color === "black" && move.r === 7))) {
    finalType = "q";
  }

  nextBoard[move.r][move.c] = { color: piece.color, type: finalType };

  if (piece.type === "k") {
    if (piece.color === "white") nextCastling.whiteKingMoved = true;
    else nextCastling.blackKingMoved = true;
  }
  if (piece.type === "r") {
    if (piece.color === "white") {
      if (from.r === 7 && from.c === 7) nextCastling.whiteRookKingSideMoved = true;
      if (from.r === 7 && from.c === 0) nextCastling.whiteRookQueenSideMoved = true;
    } else {
      if (from.r === 0 && from.c === 7) nextCastling.blackRookKingSideMoved = true;
      if (from.r === 0 && from.c === 0) nextCastling.blackRookQueenSideMoved = true;
    }
  }

  return { nextBoard, nextCastling };
}

function getLegalMovesForPiece(board, r, c, castlingRights, enPassantTarget) {
  const piece = board[r][c];
  if (!piece) return [];
  const pseudo = getPseudoMovesForPiece(board, r, c, castlingRights, enPassantTarget);
  return pseudo.filter((move) => {
    const { nextBoard } = simulateMove(board, { r, c }, move, castlingRights);
    return !isKingInCheck(nextBoard, piece.color);
  });
}

function getAllLegalMovesForColor(board, color, castlingRights, enPassantTarget) {
  const all = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = board[r][c];
      if (!p || p.color !== color) continue;
      const pieceMoves = getLegalMovesForPiece(board, r, c, castlingRights, enPassantTarget);
      for (const m of pieceMoves) {
        all.push({ from: { r, c }, ...m });
      }
    }
  }
  return all;
}

function executeMove(move) {
  const { from, r: toR, c: toC, capture, castle } = move;
  const movingPiece = state.board[from.r][from.c];
  if (!movingPiece) return;

  let capturedPieceObj = null;
  if (capture) {
    capturedPieceObj = state.board[capture.r][capture.c];
    state.board[capture.r][capture.c] = null;
  }

  state.board[from.r][from.c] = null;

  if (castle) {
    const rook = state.board[castle.rookFrom.r][castle.rookFrom.c];
    state.board[castle.rookFrom.r][castle.rookFrom.c] = null;
    state.board[castle.rookTo.r][castle.rookTo.c] = rook;
  }

  let promoted = false;
  if (
    movingPiece.type === "p" &&
    ((movingPiece.color === "white" && toR === 0) || (movingPiece.color === "black" && toR === 7))
  ) {
    movingPiece.type = "q";
    promoted = true;
  }

  state.board[toR][toC] = movingPiece;

  // Rokirovka huquqlarini yangilash
  if (movingPiece.type === "k") {
    if (movingPiece.color === "white") state.castlingRights.whiteKingMoved = true;
    else state.castlingRights.blackKingMoved = true;
  }
  if (movingPiece.type === "r") {
    if (movingPiece.color === "white") {
      if (from.r === 7 && from.c === 7) state.castlingRights.whiteRookKingSideMoved = true;
      if (from.r === 7 && from.c === 0) state.castlingRights.whiteRookQueenSideMoved = true;
    } else {
      if (from.r === 0 && from.c === 7) state.castlingRights.blackRookKingSideMoved = true;
      if (from.r === 0 && from.c === 0) state.castlingRights.blackRookQueenSideMoved = true;
    }
  }

  // En passant nishoni
  state.enPassantTarget = move.setsEnPassant ? { ...move.setsEnPassant } : null;

  // Olingan donalarni yozib qo'yish
  if (capturedPieceObj) {
    if (capturedPieceObj.color === "black") {
      state.capturedByWhite.push(capturedPieceObj);
    } else {
      state.capturedByBlack.push(capturedPieceObj);
    }
    playTone(560, 0.11, "sawtooth", 0.07);
  } else {
    playTone(360, 0.08, "triangle", 0.07);
  }

  if (promoted) {
    playTone(760, 0.16, "sine", 0.09);
  }

  const nextTurn = state.turn === "white" ? "black" : "white";
  const enemyInCheck = isKingInCheck(state.board, nextTurn);

  const sideUz = movingPiece.color === "white" ? "Oq" : "Qora";
  const pieceUz = PIECE_NAMES_UZ[movingPiece.type];
  let moveDesc = `${sideUz} ${pieceUz}: ${formatCoord(from.r, from.c)} → ${formatCoord(toR, toC)}`;
  if (castle) {
    moveDesc = `${sideUz}: Rokirovka (${castle.side === "king" ? "0-0" : "0-0-0"})`;
  } else if (capturedPieceObj) {
    moveDesc += ` ×${PIECE_NAMES_UZ[capturedPieceObj.type]}`;
  }
  if (promoted) {
    moveDesc += " (→ Farzin)";
  }
  if (enemyInCheck) {
    moveDesc += " +";
  }
  state.history.push(moveDesc);

  state.turn = nextTurn;
  state.selected = null;
  state.validMoves = [];

  checkGameOver();
  renderAll();

  if (!state.isGameOver && state.mode === "ai" && state.turn === "black") {
    scheduleAiMove();
  }
}

function checkGameOver() {
  const legalMoves = getAllLegalMovesForColor(
    state.board,
    state.turn,
    state.castlingRights,
    state.enPassantTarget
  );

  if (legalMoves.length === 0) {
    state.isGameOver = true;
    const inCheck = isKingInCheck(state.board, state.turn);
    if (inCheck) {
      const winnerText =
        state.turn === "white"
          ? state.mode === "ai"
            ? "Kompyuter Yutdi!"
            : "Qoralar G'olib Bo'ldi!"
          : "Oqlar G'olib Bo'ldi!";
      showEndModal("🏆", winnerText, "Shoh va Mot! Qonuniy yurish qolmadi.");
    } else {
      showEndModal("🤝", "Durang (Pat)!", "Qonuniy yurish qolmadi, ammo Shoh shohda emas.");
    }
  }
}

function showEndModal(icon, title, message) {
  modalIconEl.textContent = icon;
  modalTitleEl.textContent = title;
  modalMessageEl.textContent = message;
  gameOverModalEl.classList.remove("hidden");
}

function scheduleAiMove() {
  clearTimeout(state.aiTimer);
  state.aiTimer = setTimeout(() => {
    if (state.isGameOver || state.mode !== "ai" || state.turn !== "black") return;

    const moves = getAllLegalMovesForColor(
      state.board,
      "black",
      state.castlingRights,
      state.enPassantTarget
    );
    if (moves.length === 0) {
      checkGameOver();
      renderAll();
      return;
    }

    const scored = moves.map((m) => {
      let score = Math.random() * 2.5;
      if (m.capture) {
        const target = state.board[m.capture.r][m.capture.c];
        if (target) score += PIECE_VALUES[target.type] || 10;
      }
      if (m.castle) score += 8;
      // Markaz kataklarga intilish
      const centerDist = Math.abs(3.5 - m.r) + Math.abs(3.5 - m.c);
      score += (7 - centerDist) * 0.6;

      const { nextBoard } = simulateMove(state.board, m.from, m, state.castlingRights);
      if (isKingInCheck(nextBoard, "white")) score += 6;

      return { move: m, score };
    });

    scored.sort((a, b) => b.score - a.score);
    executeMove(scored[0].move);
  }, 420);
}

function handleSquareClick(r, c) {
  if (state.isGameOver) return;
  if (state.mode === "ai" && state.turn === "black") return;

  const chosenMove = state.validMoves.find((m) => m.r === r && m.c === c);
  if (chosenMove && state.selected) {
    executeMove({ from: state.selected, ...chosenMove });
    return;
  }

  const piece = state.board[r][c];
  if (piece && piece.color === state.turn) {
    const moves = getLegalMovesForPiece(
      state.board,
      r,
      c,
      state.castlingRights,
      state.enPassantTarget
    );
    state.selected = { r, c };
    state.validMoves = moves;
    playTone(290, 0.05, "sine", 0.05);
    renderAll();
  } else {
    state.selected = null;
    state.validMoves = [];
    renderAll();
  }
}

function renderBoard() {
  boardEl.innerHTML = "";
  const validMap = new Map(state.validMoves.map((m) => [`${m.r},${m.c}`, m]));
  const whiteCheckPos = isKingInCheck(state.board, "white") ? findKingPos(state.board, "white") : null;
  const blackCheckPos = isKingInCheck(state.board, "black") ? findKingPos(state.board, "black") : null;

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const sq = document.createElement("button");
      sq.type = "button";
      const isDark = (r + c) % 2 === 1;
      sq.className = `square ${isDark ? "dark" : "light"}`;
      sq.setAttribute("role", "gridcell");
      sq.setAttribute("aria-label", `${formatCoord(r, c)} katak`);

      if (state.selected && state.selected.r === r && state.selected.c === c) {
        sq.classList.add("selected");
      }

      if (
        (whiteCheckPos && whiteCheckPos.r === r && whiteCheckPos.c === c) ||
        (blackCheckPos && blackCheckPos.r === r && blackCheckPos.c === c)
      ) {
        sq.classList.add("in-check");
      }

      const validMove = validMap.get(`${r},${c}`);
      if (validMove) {
        sq.classList.add(validMove.capture ? "valid-capture" : "valid-move");
      }

      const piece = state.board[r][c];
      const canSelectThis =
        !state.isGameOver &&
        !(state.mode === "ai" && state.turn === "black") &&
        piece &&
        piece.color === state.turn;

      if (canSelectThis) {
        sq.classList.add("selectable");
      }

      if (piece) {
        const glyph = PIECE_GLYPHS[piece.color][piece.type];
        const pieceEl = document.createElement("span");
        pieceEl.className = `chess-piece ${piece.color}`;
        pieceEl.textContent = glyph;
        sq.appendChild(pieceEl);
      }

      sq.addEventListener("click", () => handleSquareClick(r, c));
      boardEl.appendChild(sq);
    }
  }
}

function renderSidebarAndBanner() {
  whiteCapturedCountEl.textContent = String(state.capturedByWhite.length);
  blackCapturedCountEl.textContent = String(state.capturedByBlack.length);
  blackLabelEl.textContent = state.mode === "ai" ? "Qoralar (Kompyuter)" : "Qoralar (2-o'yinchi)";

  whiteCapturedListEl.innerHTML = state.capturedByWhite
    .map((p) => `<span class="chess-piece black">${PIECE_GLYPHS.black[p.type]}</span>`)
    .join("");

  blackCapturedListEl.innerHTML = state.capturedByBlack
    .map((p) => `<span class="chess-piece white">${PIECE_GLYPHS.white[p.type]}</span>`)
    .join("");

  const whiteCheck = isKingInCheck(state.board, "white");
  const blackCheck = isKingInCheck(state.board, "black");

  whiteStatusTextEl.textContent = whiteCheck ? "SHOH!" : state.turn === "white" ? "Navbat" : "Kutmoqda";
  whiteStatusTextEl.className = `status-mini${whiteCheck ? " check-alert" : ""}`;

  blackStatusTextEl.textContent =
    blackCheck ? "SHOH!" : state.turn === "black" ? (state.mode === "ai" ? "O'ylamoqda" : "Navbat") : "Kutmoqda";
  blackStatusTextEl.className = `status-mini${blackCheck ? " check-alert" : ""}`;

  turnDotEl.className = `turn-dot ${state.turn === "white" ? "white-turn" : "black-turn"}`;
  if (state.turn === "white") {
    turnTextEl.textContent = "Oqlar navbati";
  } else {
    turnTextEl.textContent = state.mode === "ai" ? "Kompyuter yurmoqda..." : "Qoralar navbati";
  }

  const currentInCheck = state.turn === "white" ? whiteCheck : blackCheck;
  if (currentInCheck) {
    ruleHintEl.textContent = "⚠️ Shoh shohda! Himoyalanish yoki qochish shart!";
    ruleHintEl.classList.add("in-check");
  } else {
    ruleHintEl.textContent = "Donani tanlang va yorqin katakka yuring";
    ruleHintEl.classList.remove("in-check");
  }

  moveCountBadgeEl.textContent = `${state.history.length} yurish`;
  if (state.history.length === 0) {
    moveHistoryEl.innerHTML = '<li class="empty-history">Hali yurish qilinmadi.</li>';
  } else {
    moveHistoryEl.innerHTML = state.history
      .slice()
      .reverse()
      .map((item) => `<li>${item}</li>`)
      .join("");
  }
}

function renderAll() {
  renderBoard();
  renderSidebarAndBanner();
}

function resetGame() {
  clearTimeout(state.aiTimer);
  state.board = createInitialBoard();
  state.turn = "white";
  state.selected = null;
  state.validMoves = [];
  state.enPassantTarget = null;
  state.castlingRights = {
    whiteKingMoved: false,
    whiteRookKingSideMoved: false,
    whiteRookQueenSideMoved: false,
    blackKingMoved: false,
    blackRookKingSideMoved: false,
    blackRookQueenSideMoved: false
  };
  state.capturedByWhite = [];
  state.capturedByBlack = [];
  state.history = [];
  state.isGameOver = false;
  gameOverModalEl.classList.add("hidden");
  renderAll();
}

modePvpBtn.addEventListener("click", () => {
  state.mode = "pvp";
  modePvpBtn.classList.add("active");
  modeAiBtn.classList.remove("active");
  resetGame();
});

modeAiBtn.addEventListener("click", () => {
  state.mode = "ai";
  modeAiBtn.classList.add("active");
  modePvpBtn.classList.remove("active");
  resetGame();
});

soundBtn.addEventListener("click", () => {
  state.soundEnabled = !state.soundEnabled;
  soundBtn.textContent = state.soundEnabled ? "🔊 Ovoz: Yoqiq" : "🔇 Ovoz: O'chiq";
});

restartBtn.addEventListener("click", resetGame);
modalRestartBtn.addEventListener("click", resetGame);

resetGame();
