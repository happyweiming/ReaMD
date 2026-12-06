export function postNativeMessage(name, body = {}) {
  if (window.mdReaderNative?.platform === "Windows" && window.chrome?.webview) {
    window.chrome.webview.postMessage({ type: name, body });
    return;
  }
  window.webkit?.messageHandlers?.[name]?.postMessage(body);
}
