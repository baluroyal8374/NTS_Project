/* Vanta BIRDS over the hero video, in the brand red and gold.
   Computers only: three.js is about 150 KB compressed, so phones and tablets never download it.
   Like the video, it plays even with "reduce motion" on. If anything fails, the hero stays as it was. */
(function () {
  const wide = matchMedia('(min-width:901px) and (hover:hover) and (pointer:fine)');
  let effect, loading;

  const load = src => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });

  async function update() {
    if (!wide.matches) {
      if (effect) effect.destroy();
      effect = null;
      return;
    }
    try {
      await (loading ||= load('assets/vendor/three.min.js?v=134')
        .then(() => load('assets/vendor/vanta.birds.min.js?v=0.5.24')));
      if (effect || !wide.matches) return;
      effect = VANTA.BIRDS({
        el: document.getElementById('birds'), THREE,
        mouseControls: true, touchControls: false, gyroControls: false,
        backgroundAlpha: 0, color1: 0xa12c2f, color2: 0xf5a425, colorMode: 'lerp',
        birdSize: 1.3, quantity: 3, separation: 50
      });
    } catch (error) {
      console.warn('Hero birds are unavailable', error);
    }
  }

  // Start after the page itself has loaded.
  if (document.readyState === 'complete') update();
  else addEventListener('load', update);
  wide.addEventListener('change', update);
})();
