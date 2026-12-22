/* Lenis smooth scrolling. Touch scrolling stays native, and with "reduce motion" on
   (or without Lenis) the page scrolls as usual. */
(function () {
  if (!window.Lenis || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const linked = window.gsap && window.ScrollTrigger;
  // anchors: menu links glide to their section and respect the page's scroll-padding-top.
  const lenis = new Lenis({anchors: true, autoRaf: !linked});
  window.ntsLenis = lenis;
  if (!linked) return;
  // One clock for both, so section animations stay in step with the scroll.
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(time => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
})();
