// Runs before first paint. Scroll-reveal content starts hidden only when JavaScript runs;
// if the main module has not started within 3 seconds, show everything instead.
document.documentElement.classList.add("js");
setTimeout(() => {
  if (!window.siteReady) document.documentElement.classList.remove("js");
}, 3000);
