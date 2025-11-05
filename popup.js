async function writeToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      console.error('Clipboard fallback failed:', e);
      return false;
    }
  }
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

document.getElementById("copy").addEventListener("click", async () => {
  const status = document.getElementById('status');
  const preview = document.getElementById('preview');
  const includeTimestamps = !!document.getElementById('timestamps').checked;

  status.textContent = '';
  preview.style.display = 'none';
  preview.textContent = '';

  const tab = await getActiveTab();
  if (!tab || !/^https:\/\/www\.youtube\.com\/watch/.test(tab.url || "")) {
    status.textContent = "Open a YouTube video page and try again.";
    return;
  }

  status.textContent = "Loading transcript…";

  chrome.tabs.sendMessage(tab.id, { type: "GET_TRANSCRIPT", includeTimestamps }, async (resp) => {
    if (chrome.runtime.lastError) {
      status.textContent = "Could not run on this page. Try reloading the tab.";
      return;
    }
    if (!resp || !resp.ok) {
      status.textContent = (resp && resp.error) ? resp.error : "Transcript not found or disabled.";
      return;
    }

    const text = resp.text || "";
    const copied = await writeToClipboard(text);

    if (copied) {
      status.textContent = "Transcript copied to clipboard!";
    } else {
      status.textContent = "Copy failed — showing preview so you can copy manually.";
      preview.style.display = 'block';
      preview.textContent = text.slice(0, 8000) + (text.length > 8000 ? "\\n…(truncated for preview)" : "");
    }
  });
});
