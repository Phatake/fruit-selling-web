// Wire the global navbar search modal to jump to the shop page with the query.
(function () {
  "use strict";
  var input = document.querySelector("#searchModal input[type='search']");
  if (!input) return;

  function go() {
    var q = input.value.trim();
    if (q) window.location.href = "shop.html?search=" + encodeURIComponent(q);
  }

  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      go();
    }
  });

  var icon = document.getElementById("search-modal-icon") ||
    (document.querySelector("#searchModal .input-group-text"));
  if (icon) icon.addEventListener("click", go);
})();
