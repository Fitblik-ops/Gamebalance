// Bewust ouderwets JavaScript (ES5, geen modules): dit moet ook draaien op oude tv-browsers.
// Kan deze browser de game niet aan, dan tonen we een duidelijke melding in plaats van een leeg (blauw) scherm.
(function () {
  function webgl() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }
  function modern() {
    try {
      return 'noModule' in document.createElement('script') && typeof Promise === 'function' &&
        typeof window.fetch === 'function' && typeof Object.assign === 'function';
    } catch (e) { return false; }
  }
  var shown = false;
  function show() {
    if (shown) return;
    shown = true;
    var html =
      '<div style="position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;background:#0b1c30;color:#fff;' +
      'font-family:Arial,Helvetica,sans-serif;display:table;width:100%;height:100%">' +
      '<div style="display:table-cell;vertical-align:middle;text-align:center;padding:24px">' +
      '<div style="font-size:64px;line-height:1">&#127938;</div>' +
      '<h1 style="font-size:40px;margin:12px 0 8px">Mount Chef</h1>' +
      '<p style="font-size:24px;margin:0 0 24px;color:#ffcf78">Deze browser is te oud voor de game.</p>' +
      '<table style="margin:0 auto;text-align:left;font-size:20px;border-spacing:0 10px"><tr><td style="padding-right:14px">&#127760;</td>' +
      '<td>Installeer een andere browser op de tv (bijvoorbeeld Chrome, Firefox of Opera) en open deze pagina daarin</td></tr>' +
      '<tr><td>&#128250;</td><td>Of gebruik een Chromecast of Android TV met Chrome</td></tr>' +
      '<tr><td>&#128187;</td><td>Of sluit een laptop met HDMI aan op de tv</td></tr></table>' +
      '<p style="font-size:18px;color:#c0d3df;margin-top:24px">' + location.host + location.pathname + '</p></div></div>';
    var d = document.createElement('div');
    d.innerHTML = html;
    (document.body || document.documentElement).appendChild(d.firstChild);
  }
  window.__mountChefOldBrowser = show;
  var ok = modern() && webgl();
  if (!ok) {
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
    return;
  }
  // Laadt de game toch niet (bijvoorbeeld een fout in een oude JavaScript-motor)? Dan na 15 s ook de melding.
  setTimeout(function () { if (!window.__mountChef) show(); }, 15000);
})();
