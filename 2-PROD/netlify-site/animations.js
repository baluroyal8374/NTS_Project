/* Landing page motion (GSAP + ScrollTrigger, self-hosted in assets/vendor).
   Elements are hidden only from here, so if a script fails to load the page is simply static. */
(function () {
  const root = document.documentElement;
  const heading = document.querySelector('.hero h1');
  if (!window.gsap || !window.ScrollTrigger) {
    root.classList.remove('anim');
    return;
  }
  gsap.registerPlugin(ScrollTrigger);

  // With "reduce motion" on, things still fade in but nothing moves.
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const rise = still ? 0 : matchMedia('(max-width:560px)').matches ? 24 : 40;

  /* Main heading: words rise in one after another. The text itself is unchanged. */
  const words = heading.textContent.trim().split(/\s+/).map(text => {
    const word = document.createElement('span');
    word.style.display = 'inline-block';
    word.textContent = text;
    return word;
  });
  heading.replaceChildren(...words.flatMap((word, i) => i ? [' ', word] : [word]));
  gsap.from(words, {opacity: 0, y: rise, duration: .9, ease: 'power3.out', stagger: .14, delay: .1});
  root.classList.remove('anim');

  /* Sections: each block fades and slides in the first time it scrolls into view. */
  const blocks = gsap.utils.toArray(
    '.sh,.sv,.cat,.mi,.ap .c>div,.cr,.cn,.fc figure,.bx,.ct>div');
  gsap.set(blocks, {opacity: 0, y: rise});
  const reveal = (items, options) => gsap.to(items, {
    opacity: 1, y: 0, duration: .8, ease: 'power2.out', overwrite: true,
    clearProps: 'opacity,transform', ...options
  });
  ScrollTrigger.batch(blocks, {
    start: 'top 90%', once: true, onEnter: items => {
      // After a jump down the page, blocks already passed must not hold up the ones on screen.
      const passed = items.filter(item => item.getBoundingClientRect().bottom < 0);
      if (passed.length) reveal(passed, {duration: 0});
      const onScreen = items.filter(item => !passed.includes(item));
      if (onScreen.length) reveal(onScreen, {stagger: .1});
    }
  });

  // Late images and the FAQ change the page height. "true" waits for any scroll to finish first.
  let height = document.body.offsetHeight;
  new ResizeObserver(() => {
    if (document.body.offsetHeight === height) return;
    height = document.body.offsetHeight;
    ScrollTrigger.refresh(true);
  }).observe(document.body);

  // Never print blank sections.
  addEventListener('beforeprint', () => reveal(blocks, {duration: 0}));
})();
