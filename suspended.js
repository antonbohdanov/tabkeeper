/* TabKeeper — suspended tab placeholder page. */
"use strict";

const params = new URLSearchParams(location.search);
const url = params.get("u") || "";
const title = params.get("t") || "Tab suspended";

document.title = "😴 " + title;
document.getElementById("susp-title").textContent = title;
document.getElementById("susp-url").textContent = url;

function wake() {
  if (url) location.href = url;
}

document.getElementById("wake").addEventListener("click", wake);
document.body.addEventListener("click", (e) => {
  if (e.target.id !== "wake" && e.target.tagName !== "A") wake();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") wake();
});
