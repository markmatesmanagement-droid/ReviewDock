(function () {
  var s = document.currentScript;
  if (!s) return;
  var key = s.getAttribute('data-key');
  var mode = s.getAttribute('data-mode') || 'stream';
  var min = s.getAttribute('data-min') || '1';
  var origin = new URL(s.src).origin;
  var f = document.createElement('iframe');
  f.src = origin + '/embed/' + key + '?min=' + encodeURIComponent(min) + (mode === 'floating' ? '&mode=floating' : '');
  f.setAttribute('title', 'Customer reviews');
  f.style.border = '0';
  if (mode === 'floating') {
    f.style.cssText = 'position:fixed;left:16px;bottom:16px;width:290px;height:150px;border:0;z-index:99999;background:transparent';
    document.body.appendChild(f);
  } else {
    f.style.cssText = 'width:100%;height:640px;border:0';
    s.parentNode.insertBefore(f, s);
  }
})();
