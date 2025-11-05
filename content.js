// Utility helpers
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const qs = (sel, root = document) => root.querySelector(sel);
const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

async function openTranscriptPanelIfNeeded() {
  const engaged = qsa('ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]');
  const hasTranscriptOpen = engaged.some(panel => panel.querySelector('ytd-transcript-renderer, ytd-transcript'));
  if (hasTranscriptOpen) return true;

  const menuBtn =
    qs('ytd-menu-renderer ytd-toggle-button-renderer yt-button-shape button[aria-label*="More"]') ||
    qs('ytd-menu-renderer yt-icon-button button[aria-label*="More actions"]') ||
    qsa('ytd-menu-renderer button').find(b => /more/i.test(b.getAttribute('aria-label') || b.title || b.textContent));

  if (menuBtn) { menuBtn.click(); await sleep(250); }

  const transcriptItem = qsa('tp-yt-paper-listbox tp-yt-paper-item, ytd-popup-container tp-yt-paper-item')
    .find(item => /transcript/i.test(item.textContent || ""));
  if (transcriptItem) {
    transcriptItem.click();
    await sleep(1200);
    const openedNow = qsa('ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]')
      .some(panel => panel.querySelector('ytd-transcript-renderer, ytd-transcript'));
    return openedNow;
  }

  const directBtn = qsa('button').find(b => /transcript/i.test(b.textContent || b.ariaLabel || ""));
  if (directBtn) { directBtn.click(); await sleep(1200); return true; }

  return false;
}

function findTranscriptScrollable() {
  return (
    qs('ytd-transcript-renderer #segments-container') ||
    qs('ytd-transcript-segment-list-renderer') ||
    qs('ytd-transcript-renderer [role=\"list\"]') ||
    qsa('ytd-engagement-panel-section-list-renderer[visibility=\"ENGAGEMENT_PANEL_VISIBILITY_EXPANDED\"] *')
      .find(el => el.scrollHeight > (el.clientHeight || 0) + 20)
  );
}

async function fullyLoadTranscript() {
  const scrollBox = findTranscriptScrollable();
  if (!scrollBox) return;
  let last = -1;
  for (let i = 0; i < 60; i++) {
    scrollBox.scrollTop = scrollBox.scrollHeight;
    await sleep(200);
    const h = scrollBox.scrollHeight;
    if (h <= last) break;
    last = h;
  }
}

function extractSegmentsRaw() {
  const segs = qsa('ytd-transcript-segment-renderer, yt-transcript-segment-renderer, .segment');
  if (segs.length === 0) return [];

  const getText = (el, sels) => {
    for (const s of sels) {
      const n = el.querySelector(s);
      if (n && n.textContent) return n.textContent.trim();
    }
    return "";
  };

  return segs.map(seg => ({
    time: getText(seg, ['.segment-timestamp', '#segment-timestamp', '[id*=\"timestamp\"]', '.timestamp']),
    text: getText(seg, ['.segment-text', '#segment-text', '[id*=\"text\"]', '.text'])
  })).filter(s => s.text);
}

async function getTranscriptText(includeTimestamps) {
  const onWatch = /\/watch\?/.test(location.href);
  if (!onWatch) throw new Error("Open a YouTube video page first.");
  await openTranscriptPanelIfNeeded();
  await fullyLoadTranscript();

  const segs = extractSegmentsRaw();
  if (!segs || segs.length === 0) {
    throw new Error("Transcript not found (it may be disabled, or the UI changed).");
  }

  // Force boolean to avoid undefined/ambiguous message values
  const withTs = includeTimestamps === true;

  const lines = segs.map(s => withTs && s.time ? `${s.time} ${s.text}` : s.text);
  // Space-separated paragraph
  return lines.join(" ");
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "GET_TRANSCRIPT") {
    (async () => {
      try {
        const text = await getTranscriptText(msg && msg.includeTimestamps === true);
        sendResponse({ ok: true, text });
      } catch (e) {
        sendResponse({ ok: false, error: e?.message || String(e) });
      }
    })();
    return true;
  }
});
