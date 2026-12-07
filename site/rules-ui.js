/* CSP-safe local rule catalog search & filter (0 network requests) */
(function () {
  var searchInput = document.getElementById("rules-search");
  var catSelect = document.getElementById("rules-category");
  var sevSelect = document.getElementById("rules-severity");
  var countEl = document.getElementById("rules-visible-count");
  var cards = Array.prototype.slice.call(document.querySelectorAll("[data-rule-card]"));
  if (!cards.length) return;

  function applyFilter() {
    var q = (searchInput && searchInput.value ? searchInput.value : "").trim().toLowerCase();
    var cat = catSelect ? catSelect.value : "all";
    var sev = sevSelect ? sevSelect.value : "all";
    var shown = 0;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      var matchCat = cat === "all" || c.getAttribute("data-category") === cat;
      var matchSev = sev === "all" || c.getAttribute("data-severity") === sev;
      var hay = c.getAttribute("data-search") || "";
      var matchQ = !q || hay.indexOf(q) !== -1;
      var visible = matchCat && matchSev && matchQ;
      c.hidden = !visible;
      if (visible) shown++;
    }
    if (countEl) {
      countEl.textContent = "Showing " + shown + " of " + cards.length + " entries";
    }
  }

  if (searchInput) searchInput.addEventListener("input", applyFilter);
  if (catSelect) catSelect.addEventListener("change", applyFilter);
  if (sevSelect) sevSelect.addEventListener("change", applyFilter);
  applyFilter();

  var copyBtns = document.querySelectorAll("[data-copy-anchor]");
  for (var j = 0; j < copyBtns.length; j++) {
    copyBtns[j].addEventListener("click", function (ev) {
      var btn = ev.currentTarget;
      var anchor = btn.getAttribute("data-copy-anchor") || "";
      var url = window.location.origin + window.location.pathname + "#" + anchor;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          var prev = btn.textContent;
          btn.textContent = "Copied #" + anchor;
          window.setTimeout(function () { btn.textContent = prev; }, 1600);
        });
      }
    });
  }
})();
