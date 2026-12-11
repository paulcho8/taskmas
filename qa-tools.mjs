// QA helper (untracked, not part of the app). Loaded via dynamic import from
// browser eval. Provides seeding + geometry measurement for layout QA.

const NAMES = ["Avery", "Bennett", "Carmen", "Dashiell", "Elowen", "Finnegan",
  "Gwendolyn", "Harrison", "Isadora", "Jonathan", "Katherine", "Leopold",
  "Miranda", "Nathaniel"];

export function seed(n) {
  const guests = {};
  for (let i = 0; i < n; i++) {
    guests["g" + i] = {
      name: NAMES[i] || "Guest " + i, task: "Task " + i,
      checkedIn: true, checkedInAt: Date.now(), claims: {}, bonus: i % 3,
      createdAt: i + 1,
    };
  }
  let db = { guests: {}, settings: {} };
  try { db = JSON.parse(localStorage.getItem("taskmas:db")) || db; } catch (_) {}
  db.guests = guests;
  localStorage.setItem("taskmas:db", JSON.stringify(db));
  try { new BroadcastChannel("taskmas").postMessage("sync"); } catch (_) {}
  return "seeded " + n;
}

export async function set(patch) {
  const store = await (await import("/js/store.js")).getStore();
  await store.updateSettings(patch);
  return "set " + JSON.stringify(patch);
}

export async function punish(mode) {
  const storeMod = await import("/js/store.js");
  const store = await storeMod.getStore();
  const long = storeMod.DEFAULT_SETTINGS.punishment +
    " Also, whoever lands in last place must deliver a heartfelt two-minute" +
    " toast written by the winners, wearing the ugliest sweater available," +
    " while everyone records it for the group chat forever and ever.";
  await store.updateSettings({
    punishment: mode === "long" ? long : storeMod.DEFAULT_SETTINGS.punishment,
  });
  return "punish " + mode;
}

export function wifi(on) {
  if (on) {
    localStorage.setItem("taskmas:wifiCard",
      JSON.stringify({ ssid: "AP", pass: "x", sec: "WPA", showpw: "no" }));
  } else {
    localStorage.removeItem("taskmas:wifiCard");
  }
  window.dispatchEvent(new StorageEvent("storage", { key: "taskmas:wifiCard" }));
  return "wifi " + on;
}

export function longMusic() {
  const el = document.getElementById("music");
  el.hidden = false;
  el.innerHTML = '<img class="art" alt="" style="background:#ccc"/>' +
    '<div class="meta"><div class="title">All I Want for Christmas Is You ' +
    "(Mariah Carey Extended Festive Remaster 2026)</div>" +
    '<div class="artist">Mariah Carey feat. The Royal Philharmonic Concert ' +
    "Orchestra &amp; Friends</div>" +
    '<div class="bar"><i style="width:50%"></i></div></div>' +
    '<span class="tvtag">Display only</span>';
  return "longMusic";
}

export function measure() {
  const vp = {
    iw: innerWidth, ih: innerHeight,
    sw: document.documentElement.scrollWidth,
    sh: document.documentElement.scrollHeight,
  };
  const vis = (el) => !!el && el.getClientRects().length > 0;
  const rect = (sel) => {
    const el = document.querySelector(sel);
    if (!vis(el)) return null;
    const b = el.getBoundingClientRect();
    return { t: +b.top.toFixed(1), l: +b.left.toFixed(1),
             r: +b.right.toFixed(1), b: +b.bottom.toFixed(1) };
  };
  const R = {
    header: rect(".tv-header"), timer: rect(".tv-timer"),
    qrCard: rect(".qr-card"), punish: rect(".punish-mini"),
    music: rect("#music"), wifi: rect("#wifi-card"),
    legend: rect(".tree-legend"), legend1: rect(".tree-legend span"),
    treeSvg: rect("#tree svg"), qrMini: rect("#qr-mini"),
    board: rect("#board"), boardFoot: rect(".board-foot"),
    review: rect(".review-card"),
  };
  let maxRowBottom = null;
  document.querySelectorAll(".board-row").forEach((el) => {
    const b = el.getBoundingClientRect().bottom;
    if (maxRowBottom === null || b > maxRowBottom) maxRowBottom = +b.toFixed(1);
  });
  R.maxRowBottom = maxRowBottom;
  const ov = (a, b) => !!(a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b);
  const c = {};
  c.view = document.getElementById("view-checkin").classList.contains("active")
    ? "checkin" : "board";
  c.cols2 = !!document.querySelector(".board.cols2");
  c.demoBanner = !!document.querySelector(".demo-banner");
  c.noHScroll = vp.sw <= vp.iw;
  c.noVScroll = vp.sh <= vp.ih;
  c.negTop = Object.entries(R)
    .filter(([k, v]) => v && typeof v === "object" && v.t < 0).map(([k]) => k);
  if (c.view === "checkin") {
    c.qrBelowTimer = R.qrCard && R.timer ? R.qrCard.t >= R.timer.b + 12 : null;
    c.qrTimerGap = R.qrCard && R.timer ? +(R.qrCard.t - R.timer.b).toFixed(1) : null;
    c.punishAboveMusic = R.punish && R.music ? R.punish.b <= R.music.t - 12 : null;
    c.punishMusicGap = R.punish && R.music ? +(R.music.t - R.punish.b).toFixed(1) : null;
    c.punishMusicOverlapX = ov(
      R.punish && { ...R.punish, t: 0, b: 1 }, R.music && { ...R.music, t: 0, b: 1 });
    c.svgBelowHeader = R.treeSvg && R.header ? R.treeSvg.t >= R.header.b : null;
    c.svgHeaderGap = R.treeSvg && R.header ? +(R.treeSvg.t - R.header.b).toFixed(1) : null;
    if (R.wifi) {
      c.wifiClearOfLegend = R.legend1 ? R.wifi.r <= R.legend1.l - 8 : null;
      c.wifiLegendOverlap = ov(R.wifi, R.legend1);
      c.wifiBottomOk = R.wifi.b <= vp.ih - 8;
      c.wifiMusicOverlap = ov(R.wifi, R.music);
    }
  } else {
    c.lastRowOk = R.maxRowBottom !== null ? R.maxRowBottom <= vp.ih - 8 : null;
    c.footVisible = R.boardFoot ? R.boardFoot.b <= vp.ih : null;
    c.qrMiniBoardOverlap = ov(R.qrMini, R.board);
    c.qrMiniFootOverlap = ov(R.qrMini, R.boardFoot);
    c.qrMiniMusicOverlap = ov(R.qrMini, R.music);
    c.musicBoardOverlap = ov(R.music, R.board);
    c.musicFootOverlap = ov(R.music, R.boardFoot);
    c.reviewFits = R.review
      ? R.review.b <= vp.ih - 8 && R.header && R.review.t >= R.header.b : null;
    c.overlaysHidden = !R.qrMini && !R.wifi;
  }
  return { vp, R, c };
}
