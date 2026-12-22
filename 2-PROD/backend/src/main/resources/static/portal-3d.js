/* The home page's 3D dawn scene behind the login page, the portal header and the small pages.
   Appearance only: it adds one picture behind the page and never touches the page's own content.
   Without WebGL, or if a file is missing, the sunrise colours in portal-3d.css remain. */
(function () {
  const body = document.body, frame = document.createElement('div'), canvas = document.createElement('canvas');
  const fixedView = body.dataset.scene;  // set on pages that are not the portal
  frame.className = 'nts3d';
  frame.setAttribute('aria-hidden', 'true');
  frame.append(canvas);
  body.prepend(frame);

  // The portal redraws itself: body.out is the login page, body.in is signed in.
  const view = () => fixedView || (body.classList.contains('out') ? 'emblem' : body.classList.contains('in') ? (innerWidth > 1000 ? 'band' : 'hills') : '');

  const header = () => document.documentElement.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', header, {passive: true});
  header();

  // Cards swing in when another section is opened, not on every refresh of the same one.
  const app = document.getElementById('app');
  let section = '', timer;
  if (app) new MutationObserver(() => {
    const heading = app.querySelector('.tabs .on, .box h2'), name = heading ? heading.textContent : '';
    if (!name || name === section) return;
    section = name;
    document.documentElement.classList.add('turn');
    clearTimeout(timer);
    timer = setTimeout(() => document.documentElement.classList.remove('turn'), 900);
  }).observe(app, {childList: true});

  // A soft glow spreads from the point where a button is pressed. It never changes what the button does.
  document.addEventListener('pointerdown', event => {
    const button = event.target.closest && event.target.closest('.b,.g,.box .go,body[data-scene] button');
    if (!button || button.disabled) return;
    const box = button.getBoundingClientRect(), glow = document.createElement('i');
    glow.className = 'touch';
    glow.style.left = event.clientX - box.left + 'px';
    glow.style.top = event.clientY - box.top + 'px';
    glow.addEventListener('animationend', () => glow.remove());
    button.append(glow);
  }, {passive: true});

  const load = src => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Could not load ' + src));
    document.head.append(script);
  });
  async function start() {
    if (navigator.connection && navigator.connection.saveData) return;
    try {
      const test = document.createElement('canvas');
      if (!(test.getContext('webgl2') || test.getContext('webgl'))) return;
      await load('assets/vendor/three.min.js?v=134');
      await load('home-scene.js?v=2');
      // The sky follows the clock: dawn and dusk colours, brighter through the working day.
      const hour = new Date().getHours() + new Date().getMinutes() / 60;
      NTSScene.backdrop({canvas, view, day: Math.max(0, .42 * Math.sin((hour - 6) / 12 * Math.PI))});
      frame.classList.add('on');
    } catch (error) {
      console.warn('3D background is unavailable', error);
    }
  }
  if (document.readyState === 'complete') start();
  else addEventListener('load', start);
})();
