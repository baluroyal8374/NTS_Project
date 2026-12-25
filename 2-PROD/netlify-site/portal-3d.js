/* The home page's 3D dawn scene behind the login page, the portal header and the small pages.
   Appearance only: one picture behind the page, plus the sign-in and attendance water effects.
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

  /* Sign-in effects. login() calls these if they are here; signing in itself does not depend on them.
     start: water begins to flow into the Sign in button. done: it fills to the end, then the portal opens.
     wrong: the water turns purple and drains away, and the two fields are highlighted until something is typed. */
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let tank = null;
  function fillButton(button) {
    const water = document.createElement('canvas'), pen = water.getContext('2d'), words = button.textContent;
    const width = button.clientWidth, height = button.clientHeight, scale = Math.min(devicePixelRatio || 1, 2);
    water.className = 'water';
    water.width = width * scale;
    water.height = height * scale;
    pen.scale(scale, scale);
    button.append(water);
    button.classList.add('tank');
    const self = {level: 0, goal: .38, pace: 1.6, red: false, stopped: false};
    self.say = text => { button.firstChild.data = text; };
    self.stop = () => {
      self.stopped = true;
      water.remove();
      button.classList.remove('tank', 'full');
      self.say(words);
      if (tank === self) tank = null;
    };
    self.full = () => button.classList.add('full');
    self.say('Signing in…');
    // the words are drawn here so that they stay readable on both sides of the water's edge
    const style = getComputedStyle(button), font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const write = colour => {
      pen.font = font;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillStyle = colour;
      pen.fillText(button.firstChild.data, width / 2, height / 2 + 1);
    };
    let before = performance.now();
    requestAnimationFrame(function flow(now) {
      if (self.stopped || !button.isConnected) return;
      const step = Math.min(.05, Math.max(0, (now - before) / 1000)), time = now / 1000;
      before = now;
      self.level += Math.max(-step * self.pace, Math.min(step * self.pace, (self.goal - self.level) * step * 7));
      pen.clearRect(0, 0, width, height);
      pen.save();
      // two layers with a rippling front edge, the paler one a little ahead
      for (const [ahead, fill, speed] of [[7, self.red ? '#c4b5fd' : '#7fa88d', 5], [0, self.red ? '#8b5cf6' : '#2a5239', 7]]) {
        const edge = self.level * (width + 26) - 13 + ahead;
        pen.fillStyle = fill;
        pen.beginPath();
        pen.moveTo(0, 0);
        for (let y = 0; y <= height; y += 3) pen.lineTo(edge + Math.sin(y * .13 + time * speed) * 5 + Math.sin(y * .29 - time * 4) * 2, y);
        pen.lineTo(0, height);
        pen.fill();
      }
      write('#1f3d2b');
      pen.clip();
      pen.fillStyle = self.red ? '#8b5cf6' : '#2a5239';
      pen.fillRect(0, 0, width, height);
      pen.fillStyle = 'rgba(255,255,255,.35)';
      for (let i = 0; i < 14; i++) {
        const x = (i * 53 + time * 26) % width, y = height - (i * 17 + time * (14 + i % 5 * 5)) % height;
        if (x > self.level * width - 14) continue;
        pen.beginPath();
        pen.arc(x, y, 1.2 + i % 3, 0, 7);
        pen.fill();
      }
      write('#fff');
      pen.restore();
      requestAnimationFrame(flow);
    });
    return self;
  }
  const pause = time => new Promise(resolve => setTimeout(resolve, time));
  const fields = () => ['uid', 'pw'].map(id => document.getElementById(id)).filter(Boolean);
  function clearWrong() {
    for (const field of fields()) {
      field.classList.remove('wrong');
      field.removeAttribute('aria-invalid');
    }
    const box = document.querySelector('.box');
    if (box) box.classList.remove('shake');
  }
  window.ntsSignIn = {
    start() {
      const button = document.querySelector('.box .go');
      clearWrong();
      const note = document.getElementById('err');
      if (note) note.textContent = '';
      if (button && !tank) tank = fillButton(button);
    },
    async done() {
      if (!tank) return;
      const now = tank;
      now.goal = 1.04;
      now.pace = 1.5;
      await pause(950);
      now.say('Signed in ✓');
      now.full();
      await pause(450);
      if (tank === now) tank = null;
    },
    wrong(message) {
      const now = tank;
      if (now) {
        now.red = true;
        now.goal = -.1;
        now.say('Sign in');
        setTimeout(now.stop, 800);
      }
      if (!/invalid|password/i.test(message)) return;  // a connection problem is not the visitor's mistake
      for (const field of fields()) {
        field.classList.add('wrong');
        field.setAttribute('aria-invalid', 'true');
      }
      if (!calm) document.querySelector('.box').classList.add('shake');
    }
  };
  if (app) app.addEventListener('input', event => { if (event.target.classList.contains('wrong')) clearWrong(); });

  // The attendance figure is shown as a water level. The number itself is not touched.
  if (app) new MutationObserver(() => {
    for (const stat of app.querySelectorAll('.stat:not(.level)')) {
      if (stat.querySelector('span').textContent !== 'Attendance') continue;
      stat.style.setProperty('--level', parseInt(stat.querySelector('b').textContent) || 0);
      stat.classList.add('level');
    }
  }).observe(app, {childList: true});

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
      await load('home-scene.js?v=3');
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
