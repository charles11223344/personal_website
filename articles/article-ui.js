(() => {
  "use strict";

  const progress = document.createElement("div");
  progress.className = "article-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.prepend(progress);

  const topButton = document.createElement("button");
  topButton.className = "reading-top";
  topButton.type = "button";
  topButton.setAttribute("aria-label", "返回文章顶部");
  topButton.textContent = "↑";
  document.body.append(topButton);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0;

  function updateReadingState() {
    frame = 0;
    const scrollable = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, window.scrollY / scrollable));
    progress.style.transform = `scaleX(${ratio})`;
    topButton.classList.toggle("is-visible", window.scrollY > 700);
  }

  window.addEventListener("scroll", () => {
    if (frame) return;
    frame = window.requestAnimationFrame(updateReadingState);
  }, { passive: true });

  topButton.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  });

  const tocLinks = [...document.querySelectorAll('.toc-card a[href^="#"]')];
  const headingMap = new Map();
  for (const link of tocLinks) {
    const id = decodeURIComponent(link.hash.slice(1));
    const heading = document.getElementById(id);
    if (heading) headingMap.set(heading, link);
  }

  if (headingMap.size && "IntersectionObserver" in window) {
    let currentLink = null;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top);
      if (!visible.length) return;
      const nextLink = headingMap.get(visible[0].target);
      if (!nextLink || nextLink === currentLink) return;
      if (currentLink) currentLink.removeAttribute("aria-current");
      nextLink.setAttribute("aria-current", "true");
      currentLink = nextLink;
    }, { rootMargin: "-18% 0px -68% 0px", threshold: 0 });
    for (const heading of headingMap.keys()) observer.observe(heading);
  }

  updateReadingState();
})();
