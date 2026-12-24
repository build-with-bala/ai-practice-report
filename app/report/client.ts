/**
 * The report's own script, after the kit's: a cite brings its exhibit into view, and the share card's fields and
 * downloads. The downloads are made on the page from what it already holds: no request, no code from strings, no HTML
 * written.
 */
export const REPORT_CLIENT: string = String.raw`(function () {
"use strict";
var doc = document;
doc.addEventListener("click", function (e) {
  var c = e.target instanceof Element ? e.target.closest("button[data-cite]") : null;
  var t = c && c.getAttribute("aria-pressed") === "true" ? doc.getElementById(c.getAttribute("data-cite")) : null;
  if (t) t.scrollIntoView({ block: "start" });
});
var card = doc.querySelector("svg.share-card"), island = doc.getElementById("aipr-share");
if (!card || !island) return;
var share = JSON.parse(island.textContent);
doc.querySelectorAll("button[data-card-field]").forEach(function (b) {
  b.addEventListener("click", function () {
    var on = b.getAttribute("aria-pressed") !== "true", f = b.getAttribute("data-card-field");
    b.setAttribute("aria-pressed", String(on));
    [card.querySelector('[data-field="' + f + '"]'), doc.querySelector('[data-field-text="' + f + '"]')].forEach(function (g) {
      if (!g) return;
      if (on) g.removeAttribute("hidden"); else g.setAttribute("hidden", "");
    });
  });
});
function fontRules() {
  var out = [];
  Array.prototype.forEach.call(doc.styleSheets, function (sheet) {
    Array.prototype.forEach.call(sheet.cssRules, function (r) {
      if (r instanceof CSSFontFaceRule && /Archivo|JetBrains/.test(r.style.getPropertyValue("font-family"))) out.push(r.cssText);
    });
  });
  return out.join("\n");
}
function svgText() {
  var svg = card.cloneNode(true), ns = "http://www.w3.org/2000/svg";
  svg.querySelectorAll("[hidden]").forEach(function (g) { g.remove(); });
  var defs = doc.querySelector(".kit-defs defs");
  if (defs) svg.insertBefore(defs.cloneNode(true), svg.firstChild);
  var style = doc.createElementNS(ns, "style");
  style.textContent = fontRules() + "\n" + share.cardCss;
  svg.insertBefore(style, svg.firstChild);
  return new XMLSerializer().serializeToString(svg);
}
function save(href, name) {
  var a = doc.createElement("a");
  a.href = href;
  a.download = name;
  doc.body.appendChild(a);
  a.click();
  a.remove();
}
doc.querySelectorAll("button[data-card-save]").forEach(function (b) {
  b.addEventListener("click", function () {
    var url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText());
    if (b.getAttribute("data-card-save") === "svg") { save(url, share.stem + ".share-card.svg"); return; }
    var img = new Image();
    img.src = url;
    img.decode().then(function () {
      var c = doc.createElement("canvas");
      c.width = 2400;
      c.height = 1260;
      c.getContext("2d").drawImage(img, 0, 0, 2400, 1260);
      save(c.toDataURL("image/png"), share.stem + ".share-card.png");
    }).catch(function () { b.textContent = "PNG not supported here: use SVG"; });
  });
});
})();`;
