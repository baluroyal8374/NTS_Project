/* Home page motion: loads the 3D scenes, then moves the page's own elements with the scroll.
   Everything is readable without this file; if 3D is unavailable the page falls back to its plain layout. */
(function () {
  const root = document.documentElement;
  // With "reduce motion" on, the scenes still play (the owner's choice for this page),
  // but nothing follows the pointer and elements fade in without moving.
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const stage = document.getElementById('stage'), hero = stage.querySelector('.hero');
  const stops = [...stage.querySelectorAll('.stop')], rail = [...stage.querySelectorAll('.rail a')];
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));

  const load = src => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Could not load ' + src));
    document.head.append(script);
  });

  function showStop(index) {
    stops.forEach((stop, i) => {
      stop.classList.toggle('on', i === index);
      stop.classList.toggle('past', index > i);
    });
    if (index >= 0) rail.forEach((link, i) => link.classList.toggle('on', i <= index));
    else if (scrollY < innerHeight) rail.forEach(link => link.classList.remove('on'));
  }

  async function start3d() {
    try {
      await load('assets/vendor/three.min.js?v=134');
      await Promise.all([load('home-scene.js?v=2'), load('home-objects.js?v=2')]);
      NTSScene.start({
        stage, canvas: document.getElementById('scene'), calm, onStop: showStop,
        onReady: () => root.classList.add('ready3d')
      });
      NTSObjects.start({cards: [...document.querySelectorAll('[data-object]')], map: document.querySelector('.map'), calm});
    } catch (error) {
      console.warn('3D is unavailable', error);
      root.classList.remove('has3d', 'ready3d');
    }
    if (window.ScrollTrigger) ScrollTrigger.refresh(true);
  }
  if (root.classList.contains('has3d')) {
    if (document.readyState === 'complete') start3d();
    else addEventListener('load', start3d);
  }

  // Four stops share the stage; see scrolled() in home-scene.js.
  rail.forEach((link, i) => link.addEventListener('click', event => {
    event.preventDefault();
    const top = (i + 1) / 4.35 * (stage.offsetHeight - stage.querySelector('.view').offsetHeight);
    if (window.ntsLenis) ntsLenis.scrollTo(top, {duration: 1.6});
    else scrollTo({top, behavior: calm ? 'auto' : 'smooth'});
  }));

  const lid = document.querySelector('.laptop'), sign = document.querySelector('.sign');
  function onScroll() {
    const view = innerHeight;
    if (root.classList.contains('has3d')) {
      const left = clamp(1 - scrollY / (view * .55));
      stage.style.setProperty('--hero', left);
      hero.classList.toggle('gone', !left);
      stage.style.setProperty('--mist', clamp((scrollY - (stage.offsetHeight - view * 1.5)) / (view * .5)));
    }
    if (calm) return;
    lid.style.setProperty('--open', clamp((view - lid.getBoundingClientRect().top) / (view * .72)));
    const box = sign.getBoundingClientRect();
    sign.style.setProperty('--turn', clamp((box.top + box.height / 2 - view / 2) / view, -1, 1));
  }
  addEventListener('scroll', onScroll, {passive: true});
  addEventListener('resize', onScroll);
  onScroll();

  for (const card of document.querySelectorAll('.course')) {
    card.addEventListener('pointermove', event => {
      const box = card.getBoundingClientRect();
      card.style.setProperty('--mx', event.clientX - box.left + 'px');
      card.style.setProperty('--my', event.clientY - box.top + 'px');
    }, {passive: true});
  }

  if (!calm && matchMedia('(hover:hover) and (pointer:fine)').matches) {
    for (const card of document.querySelectorAll('[data-tilt]')) {
      card.addEventListener('pointermove', event => {
        const box = card.getBoundingClientRect();
        card.style.setProperty('--ry', ((event.clientX - box.left) / box.width - .5) * 16 + 'deg');
        card.style.setProperty('--rx', (.5 - (event.clientY - box.top) / box.height) * 12 + 'deg');
      });
      card.addEventListener('pointerleave', () => {
        card.style.removeProperty('--rx');
        card.style.removeProperty('--ry');
      });
    }
  }

  // A soft glow spreads from the point where a button is pressed. It never changes what the button does.
  document.addEventListener('pointerdown', event => {
    const button = event.target.closest && event.target.closest('.btn,.nv ul a.lg');
    if (!button || button.disabled) return;
    const box = button.getBoundingClientRect(), glow = document.createElement('i');
    glow.className = 'touch';
    glow.style.left = event.clientX - box.left + 'px';
    glow.style.top = event.clientY - box.top + 'px';
    glow.addEventListener('animationend', () => glow.remove());
    button.append(glow);
  }, {passive: true});

  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  const blocks = gsap.utils.toArray('.rise');
  const hidden = calm ? {opacity: 0} : {opacity: 0, y: 70, rotationX: -28, transformPerspective: 900, transformOrigin: '50% 100%'};
  gsap.set(blocks, hidden);
  const reveal = (items, options) => gsap.to(items, {
    opacity: 1, y: 0, rotationX: 0, duration: .65, ease: 'power3.out', overwrite: true, clearProps: 'opacity,transform', ...options
  });
  ScrollTrigger.batch(blocks, {
    start: 'top 99%', once: true, onEnter: items => {
      // After a jump down the page, blocks already passed must not hold up the ones on screen.
      const passed = items.filter(item => item.getBoundingClientRect().bottom < 0);
      if (passed.length) reveal(passed, {duration: 0});
      const onScreen = items.filter(item => !passed.includes(item));
      if (onScreen.length) reveal(onScreen, {stagger: .06});
    }
  });
  // Late images and the FAQ change the page height. "true" waits for any scroll to finish first.
  let height = document.body.offsetHeight;
  new ResizeObserver(() => {
    if (document.body.offsetHeight === height) return;
    height = document.body.offsetHeight;
    ScrollTrigger.refresh(true);
  }).observe(document.body);
  addEventListener('beforeprint', () => reveal(blocks, {duration: 0}));
})();
