// Share links pack the visible timetable into the URL hash.
//
// This is reader source. site.js concatenates it into the published classic
// script, so it must not import anything (docs/adr/0001-classic-script-reader.md).
// The compressor is passed in because the CDN copy is optional and the tests
// run without a browser.
export function encodeShareToken(payload, lz) {
  var json = JSON.stringify(payload);
  if (lz && lz.compressToEncodedURIComponent) {
    try { return "lz:" + lz.compressToEncodedURIComponent(json); } catch (error) { /* fall through */ }
  }
  return "b64:" + btoa(unescape(encodeURIComponent(json)));
}

export function decodeShareToken(token, lz) {
  token = String(token || "");
  try {
    if (token.indexOf("lz:") === 0) {
      if (!lz || !lz.decompressFromEncodedURIComponent) return null;
      return JSON.parse(lz.decompressFromEncodedURIComponent(token.slice(3)));
    }
    if (token.indexOf("b64:") === 0) return JSON.parse(decodeURIComponent(escape(atob(token.slice(4)))));
    return JSON.parse(decodeURIComponent(escape(atob(token))));
  } catch (error) {
    return null;
  }
}

export function readShareFromHash(hash, lz) {
  var match = /(?:^#|&)share=([^&]+)/.exec(String(hash || ""));
  if (!match) return null;
  var token = match[1];
  try { token = decodeURIComponent(token); } catch (error) { /* keep raw */ }
  var payload = decodeShareToken(token, lz);
  if (!payload || !payload.section || !Array.isArray(payload.assignments)) return null;
  return payload;
}

export function isShareHash(hash) {
  return /(?:^#|&)share=/.test(String(hash || ""));
}
