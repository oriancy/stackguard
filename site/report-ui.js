/* StackGuard Sample Audit Report UI — CSP-safe print & clipboard actions (0 network calls) */
(function () {
  "use strict";

  var printBtns = document.querySelectorAll("[data-action='print-report']");
  for (var i = 0; i < printBtns.length; i++) {
    printBtns[i].addEventListener("click", function () {
      window.print();
    });
  }

  var copySealBtn = document.getElementById("sg-copy-seal");
  var sealStatus = document.getElementById("sg-seal-status");
  if (copySealBtn) {
    copySealBtn.addEventListener("click", function () {
      var hash = copySealBtn.getAttribute("data-seal") || "";
      if (!hash) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(hash).then(
          function () {
            if (sealStatus) sealStatus.textContent = "SHA-256 seal copied.";
          },
          function () {
            if (sealStatus) sealStatus.textContent = "Copy unavailable in this browser context.";
          }
        );
      }
    });
  }
})();
