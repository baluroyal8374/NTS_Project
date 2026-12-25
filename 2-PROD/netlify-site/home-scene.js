/* The opening 3D scene of the home page: dawn over seven hills, the NTS emblem, and a lit path
   that climbs the main hill as the visitor scrolls. Needs three.js r134 (assets/vendor).
   home.js calls NTSScene.start() once the page has loaded; portal-3d.js uses NTSScene.backdrop(). */
window.NTSScene = (function () {
  // N, T, S outlines from Montserrat ExtraBold (SIL Open Font License), 1000 units per em.
  const LETTERS = {
    N: {width: 806, path: 'M70,0 L70,700 L233,700 L619,234 L542,234 L542,700 L736,700 L736,0 L573,0 L187,466 L264,466 L264,0'},
    T: {width: 635, path: 'M219,0 L219,543 L4,543 L4,700 L631,700 L631,543 L417,543 L417,0'},
    S: {width: 647, path: 'M316,-14 Q230,-14,150.5,7.5 Q71,29,21,63 L86,209 Q133,179,194.5,159.5 Q256,140,317,140 Q358,140,383,147.5 Q408,155,419.5,167.5 Q431,180,431,197 Q431,221,409,235 Q387,249,352,258 Q317,267,274.5,276 Q232,285,189.5,299 Q147,313,112,335.5 Q77,358,55,394.5 Q33,431,33,487 Q33,550,67.5,601 Q102,652,171,683 Q240,714,343,714 Q412,714,478.5,698.5 Q545,683,597,653 L536,506 Q486,533,437,546.5 Q388,560,342,560 Q301,560,276,551.5 Q251,543,240,529 Q229,515,229,497 Q229,474,250.5,460.5 Q272,447,307.5,438.5 Q343,430,385.5,421 Q428,412,470.5,398.5 Q513,385,548,362.5 Q583,340,604.5,303.5 Q626,267,626,212 Q626,151,591.5,99.5 Q557,48,488.5,17 Q420,-14,316,-14'}
  };
  const HILL = {x: 0, z: -60, height: 34, radius: 27};
  const PEAKS = [
    [HILL.x, HILL.z, HILL.height, HILL.radius],
    [-82, -92, 27, 30], [86, -112, 33, 32], [-62, -176, 42, 40],
    [34, -196, 46, 42], [118, -206, 52, 48], [-140, -220, 56, 52]
  ];
  // Where the climb stops, as positions along the path: Learn, Build, Grow, Succeed.
  const STOPS = [.1, .4, .7, 1];

  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t);

  /* ---------- terrain ---------- */
  const hash = (x, z) => {
    const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  function noise(x, z) {
    const xi = Math.floor(x), zi = Math.floor(z), u = ease(x - xi), v = ease(z - zi);
    return mix(mix(hash(xi, zi), hash(xi + 1, zi), u), mix(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
  }
  function heightAt(x, z) {
    let height = 0;
    for (const [px, pz, peak, radius] of PEAKS) {
      const d = Math.hypot(x - px, z - pz) / radius;
      height += peak * Math.exp(-Math.pow(d, 1.55));
    }
    const rough = noise(x * .05, z * .05) * 5 + noise(x * .13, z * .13) * 2;
    return height + rough * (.35 + clamp(height / 22)) - 2;
  }

  const pathPoint = t => {
    const angle = .35 + t * 5.75;
    const radius = mix(33, 1.2, Math.pow(t, .82));
    const x = HILL.x + Math.sin(angle) * radius, z = HILL.z + Math.cos(angle) * radius;
    return new THREE.Vector3(x, heightAt(x, z) + .35, z);
  };

  /* One sky function for the dome and for the haze on the hills, so they always meet. */
  const SKY = `
    uniform float uDay; uniform vec3 uSun;
    vec3 sky(vec3 d){
      float y = max(d.y, 0.);
      vec3 top = mix(vec3(.022,.026,.036), vec3(.020,.110,.230), uDay);
      vec3 mid = mix(vec3(.025,.150,.310), vec3(.050,.300,.560), uDay);
      vec3 low = mix(vec3(.090,.390,.660), vec3(.420,.720,.920), uDay);
      vec3 c = mix(low, mid, smoothstep(0., .20, y));
      c = mix(c, top, smoothstep(.12, .62, y));
      float s = max(dot(d, uSun), 0.);
      c += vec3(.36,.66,.52) * (pow(s, 10.) * .34 + pow(s, 90.) * .42) * mix(1., .55, uDay);
      return c;
    }`;

  function buildSky(uniforms) {
    return new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: SKY + `
        varying vec3 vDir; uniform float uTime;
        float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5); }
        float soft(vec2 p){
          vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(hash2(i), hash2(i + vec2(1.,0.)), f.x), mix(hash2(i + vec2(0.,1.)), hash2(i + vec2(1.,1.)), f.x), f.y);
        }
        float rnd(vec3 p){ return fract(sin(dot(p, vec3(12.98,78.23,37.72))) * 43758.5); }
        void main(){
          vec3 d = normalize(vDir);
          vec3 c = sky(d);
          float disc = smoothstep(.9966, .9972, dot(d, uSun));
          c = mix(c, mix(vec3(.90,1.,.62), vec3(.95,1.,.80), uDay), disc);
          // long, low clouds, lit from below by the sun
          vec2 q = d.xz / (abs(d.y) + .14) * vec2(.9, 1.5) + vec2(uTime * .012, 0.);
          float cloud = soft(q) * .5 + soft(q * 2.3 + 4.) * .3 + soft(q * 5.1) * .2;
          cloud = smoothstep(.5, .82, cloud) * smoothstep(.02, .12, d.y) * smoothstep(.75, .25, d.y);
          float near = pow(max(dot(d, uSun), 0.), 5.);
          vec3 lit = mix(mix(vec3(.10,.27,.46), vec3(.62,.86,.52), near), vec3(.62,.82,.98), uDay);
          c = mix(c, lit, cloud * .62);
          vec3 cell = floor(d * 130.);
          float star = step(.9975, rnd(cell)) * smoothstep(.5, .1, length(fract(d * 130.) - .5));
          c += star * smoothstep(.22, .6, d.y) * (1. - uDay) * .8;
          gl_FragColor = vec4(c, 1.);
        }`
    }));
  }

  function buildTerrain(uniforms, small) {
    const width = 460, depth = 420;
    const geometry = new THREE.PlaneGeometry(width, depth, small ? 150 : 240, small ? 140 : 220);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, 0, -100);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) position.setY(i, heightAt(position.getX(i), position.getZ(i)));
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms, extensions: {derivatives: true},
      vertexShader: 'varying vec3 vPos; varying vec3 vNormal2; void main(){ vPos = position; vNormal2 = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: SKY + `
        varying vec3 vPos; varying vec3 vNormal2; uniform vec3 uLamp;
        void main(){
          vec3 n = normalize(vNormal2);
          vec3 toEye = cameraPosition - vPos;
          float dist = length(toEye);
          float sun = max(dot(n, normalize(vec3(uSun.x, uSun.y + .25, uSun.z))), 0.);
          float front = max(dot(n, normalize(vec3(-.45,.5,.75))), 0.);
          vec3 shade = mix(vec3(.018,.030,.055), vec3(.020,.110,.220), uDay);
          vec3 lit = mix(vec3(.060,.300,.480), vec3(.160,.460,.700), uDay);
          vec3 c = shade + lit * sun * .85 + mix(vec3(.025,.120,.240), vec3(.040,.210,.400), uDay) * front;
          // the traveller's light on the slope around it
          float lamp = length(vPos - uLamp);
          c += vec3(.62,.86,.16) * (.55 / (1. + lamp * lamp * .035)) * mix(1., .35, uDay);
          // contour lines, faded out where they would be thinner than a pixel
          float level = vPos.y * .62, w = fwidth(level);
          float line = 1. - smoothstep(0., 1.3, abs(fract(level - .5) - .5) / max(w, .0001));
          line *= 1. - smoothstep(.18, .55, w);
          c = mix(c, mix(vec3(.240,.560,.860), vec3(.560,.800,.980), uDay), line * .5);
          vec3 away = normalize(vec3(-toEye.x, max(-toEye.y, 0.) + .02 * dist, -toEye.z));
          float haze = 1. - exp(-pow(dist / 185., 2.));
          haze = max(haze, smoothstep(7., -3., vPos.y) * .35 * smoothstep(25., 90., dist));
          gl_FragColor = vec4(mix(c, sky(away), haze), 1.);
        }`
    }));
  }

  // Page colours, converted for the renderer; flat() ignores the lights and stays exactly as given.
  const color = hex => new THREE.Color(hex).convertSRGBToLinear();
  const metal = (hex, metalness, roughness, more) => new THREE.MeshStandardMaterial({color: color(hex), metalness, roughness, ...more});
  const flat = (hex, more) => new THREE.MeshBasicMaterial({color: color(hex), toneMapped: false, ...more});

  let glowMap;
  function glow(size, hex = 0xffffff) {
    if (!glowMap) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const pen = canvas.getContext('2d'), light = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
      light.addColorStop(0, '#fff');
      light.addColorStop(.18, 'rgba(240,255,200,1)');
      light.addColorStop(.4, 'rgba(196,242,51,.4)');
      light.addColorStop(1, 'rgba(170,220,40,0)');
      pen.fillStyle = light;
      pen.fillRect(0, 0, 64, 64);
      glowMap = new THREE.CanvasTexture(canvas);
    }
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowMap, color: hex, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending
    }));
    sprite.scale.setScalar(size);
    return sprite;
  }

  /* ---------- emblem ---------- */
  function letterShape(path) {
    const shape = new THREE.Shape();
    for (const step of path.split(' ')) {
      const n = step.slice(1).split(',').map(Number);
      if (step[0] === 'M') shape.moveTo(n[0], n[1]);
      else if (step[0] === 'L') shape.lineTo(n[0], n[1]);
      else shape.quadraticCurveTo(n[0], n[1], n[2], n[3]);
    }
    return shape;
  }

  /* Soft studio reflections for the metal, drawn once. */
  function environment(renderer) {
    const room = new THREE.Scene();
    room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 p; void main(){
        vec3 c = mix(vec3(.05,.06,.08), vec3(.10,.17,.36), smoothstep(-.5,.7,p.y));
        c += vec3(1.7,2.3,2.5) * smoothstep(.30,.0,abs(p.y-.04)) * smoothstep(-.1,-1.,p.z);
        c += vec3(2.2,2.3,2.6) * smoothstep(.72,.9,dot(p,normalize(vec3(-.5,.75,.6))));
        c += vec3(1.1,1.1,1.3) * smoothstep(.8,.95,dot(p,normalize(vec3(.9,.1,.5))));
        gl_FragColor = vec4(c,1.);
        #include <encodings_fragment>
      }`
    })));
    const pmrem = new THREE.PMREMGenerator(renderer);
    const texture = pmrem.fromScene(room, .03).texture;
    pmrem.dispose();
    return texture;
  }

  function buildEmblem(small) {
    const emblem = new THREE.Group(), letters = [];
    const white = metal(0xf4f6ff, .35, .22);
    const gold = metal(0xf5a425, .8, .26);
    const navy = metal(0x16489a, .6, .3);

    const globe = new THREE.Group();
    globe.add(new THREE.Mesh(new THREE.SphereGeometry(5, small ? 40 : 64, small ? 28 : 44), navy));
    for (let i = 0; i < 6; i++) {
      const meridian = new THREE.Mesh(new THREE.TorusGeometry(5.02, .045, 6, 80), white);
      meridian.rotation.y = i * Math.PI / 6;
      globe.add(meridian);
    }
    for (const latitude of [-.9, -.45, 0, .45, .9]) {
      const parallel = new THREE.Mesh(new THREE.TorusGeometry(5.02 * Math.cos(latitude), .045, 6, 80), white);
      parallel.rotation.x = Math.PI / 2;
      parallel.position.y = 5.02 * Math.sin(latitude);
      globe.add(parallel);
    }
    emblem.add(globe);

    const scale = 5.6 / 700, total = 806 + 635 + 647;
    let x = -total / 2;
    for (const name of 'NTS') {
      const {width, path} = LETTERS[name];
      const geometry = new THREE.ExtrudeGeometry(letterShape(path), {
        depth: 170, bevelEnabled: true, bevelThickness: 22, bevelSize: 12, bevelOffset: -8,
        bevelSegments: small ? 2 : 4, curveSegments: small ? 5 : 9
      });
      geometry.translate(-width / 2, -350, 0);
      geometry.scale(scale, scale, scale);
      const letter = new THREE.Mesh(geometry, name === 'T' ? gold : white);
      letter.position.set((x + width / 2) * scale, 0, 5);
      letter.userData.home = letter.position.clone();
      x += width;
      letters.push(letter);
      emblem.add(letter);
    }

    // The orbit from the logo: a ribbon that is wide in front and thin at the back.
    const segments = 160, points = [], index = [];
    for (let i = 0; i <= segments; i++) {
      const a = i / segments * Math.PI * 2, half = .16 + .34 * (.5 + .5 * Math.sin(a));
      const px = Math.cos(a) * 10.6, pz = Math.sin(a) * 9.2;
      for (const [dy, out] of [[half, 1], [half, .975], [-half, .975], [-half, 1]]) points.push(px * out, dy, pz * out);
      if (i < segments) for (let k = 0; k < 4; k++) {
        const p = i * 4 + k, q = i * 4 + (k + 1) % 4;
        index.push(p, q, p + 4, q, q + 4, p + 4);
      }
    }
    const ribbon = new THREE.BufferGeometry();
    ribbon.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    ribbon.setIndex(index);
    ribbon.computeVertexNormals();
    const orbit = new THREE.Group();
    const band = new THREE.Mesh(ribbon, gold.clone());
    band.material.side = THREE.DoubleSide;
    orbit.add(band);
    // a spark that runs along the orbit and lights the letters as it passes
    const comet = new THREE.Group();
    comet.add(new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 12), flat(0xf6ffd8)), glow(3.6), new THREE.PointLight(0xc4f233, 3.2, 13, 1.4));
    orbit.add(comet);
    orbit.rotation.set(.2, 0, .27);
    emblem.add(orbit);
    return {emblem, globe, letters, orbit, comet};
  }

  /* ---------- path and birds ---------- */
  function buildPath(small) {
    const curve = new THREE.CatmullRomCurve3(Array.from({length: 90}, (_, i) => pathPoint(i / 89)));
    const group = new THREE.Group(), tubular = small ? 260 : 420, radial = 6;
    // curve.getPoint keeps the same pacing as pathPoint, so the lit part ends at the traveller.
    curve.getPointAt = curve.getPoint;
    curve.getTangentAt = curve.getTangent;
    const make = (radius, hex) => new THREE.Mesh(
      new THREE.TubeGeometry(curve, tubular, radius, radial), flat(hex));
    const track = make(.13, 0x4d86c4), lit = make(.21, 0xc4f233);
    group.add(track, lit);

    const markers = STOPS.map(stop => {
      const marker = new THREE.Group(), base = pathPoint(stop);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, 4.4, 8), flat(0xfff1d6));
      post.position.y = 2;
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.5, 10, 1), flat(0xc4f233, {side: THREE.DoubleSide}));
      flag.geometry.translate(1.35, 0, 0);
      flag.position.y = 3.35;
      marker.add(post, flag);
      marker.position.copy(base);
      marker.userData = {flag, stop};
      group.add(marker);
      return marker;
    });

    const traveller = glow(4.6);
    traveller.material.depthTest = false;
    group.add(traveller);
    return {group, curve, lit, markers, traveller, steps: tubular, perStep: radial * 6};
  }

  function buildBirds(count) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 18), 3));
    const mesh = new THREE.Mesh(geometry, flat(0xffe3b8, {side: THREE.DoubleSide}));
    mesh.frustumCulled = false;
    const birds = Array.from({length: count}, (_, i) => ({
      offset: hash(i, 3) * .9, radius: 30 + hash(i, 5) * 13, lift: hash(i, 7) * 8, flap: hash(i, 9) * 6, size: .7 + hash(i, 11) * .6
    }));
    const update = time => {
      const array = geometry.attributes.position.array;
      birds.forEach((bird, i) => {
        const a = time * .13 + bird.offset, c = Math.cos(a), s = Math.sin(a), size = bird.size;
        const x = HILL.x + s * bird.radius * 1.25, z = HILL.z + 26 + c * bird.radius, y = 23 + bird.lift + Math.sin(time * .5 + bird.flap) * 1.2;
        const wing = Math.sin(time * 6 + bird.flap) * size * .75;
        // heading (c, -s); wings spread along (s, c)
        const put = (o, along, side, up) => {
          array[o] = x + c * along + s * side;
          array[o + 1] = y + up;
          array[o + 2] = z - s * along + c * side;
        };
        const o = i * 18;
        put(o, .55 * size, 0, 0); put(o + 3, -.45 * size, 0, 0); put(o + 6, -.35 * size, 1.5 * size, wing);
        put(o + 9, .55 * size, 0, 0); put(o + 12, -.45 * size, 0, 0); put(o + 15, -.35 * size, -1.5 * size, wing);
      });
      geometry.attributes.position.needsUpdate = true;
    };
    return {mesh, update};
  }

  /* A lake in the valley. While mirror() is called it shows a true reflection, drawn at reduced size
     from a camera below the surface; otherwise it reflects the sky colours only. */
  const LAKE = 1;
  function buildLake(uniforms, small) {
    const target = new THREE.WebGLRenderTarget(small ? 420 : 900, small ? 420 : 560);
    const below = new THREE.PerspectiveCamera(), place = new THREE.Matrix4(), aim = new THREE.Vector3();
    const own = {uMirror: {value: target.texture}, uHas: {value: 0}, uPlace: {value: place}};
    const lake = new THREE.Mesh(new THREE.PlaneGeometry(900, 700).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: Object.assign(own, uniforms),
      vertexShader: 'uniform mat4 uPlace; varying vec3 vPos; varying vec4 vAt; void main(){ vec4 w = modelMatrix * vec4(position,1.); vPos = w.xyz; vAt = uPlace * w; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: SKY + `
        uniform sampler2D uMirror; uniform float uHas; uniform float uTime; varying vec3 vPos; varying vec4 vAt;
        void main(){
          vec3 ray = vPos - cameraPosition;
          float dist = length(ray);
          vec3 d = ray / dist;
          float calmness = 1. / (1. + dist * .035);
          vec2 wave = vec2(
            sin(vPos.x * .9 + vPos.z * .5 + uTime * 1.1) + sin(vPos.z * 1.7 - uTime * 1.4) * .7,
            sin(vPos.z * 1.3 + uTime * 1.3) + sin(vPos.x * .6 - vPos.z * 2.1 + uTime) * .7);
          vec3 up = normalize(vec3(wave.x * .02, 1., wave.y * .035));
          vec3 r = reflect(d, up);
          vec3 c = sky(vec3(r.x, abs(r.y), r.z));
          vec2 at = vAt.xy / vAt.w + wave * vec2(.004, .011) * calmness;
          c = mix(c, texture2D(uMirror, clamp(at, .002, .998)).rgb, uHas);
          float facing = pow(1. - max(-d.y, 0.), 2.2);
          c = mix(mix(vec3(.012,.045,.095), vec3(.020,.150,.300), uDay), c, .34 + .6 * facing);
          c += vec3(.80,1.,.50) * pow(max(dot(r, uSun), 0.), 260.) * .9;
          float haze = 1. - exp(-pow(dist / 185., 2.));
          gl_FragColor = vec4(mix(c, sky(vec3(d.x, .02, d.z)), haze), 1.);
        }`
    }));
    lake.position.set(0, LAKE, -100);
    const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
    // shift: the camera's view offset, as parts of the screen
    function mirror(renderer, scene, camera, look, shiftX, shiftY) {
      below.fov = camera.fov;
      below.aspect = camera.aspect;
      below.near = camera.near;
      below.far = camera.far;
      below.position.set(camera.position.x, 2 * LAKE - camera.position.y, camera.position.z);
      below.lookAt(aim.set(look.x, 2 * LAKE - look.y, look.z));
      below.setViewOffset(1000, 1000, shiftX * 1000, -shiftY * 1000, 1000, 1000);
      below.updateMatrixWorld();
      place.copy(bias).multiply(below.projectionMatrix).multiply(below.matrixWorldInverse);
      lake.visible = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, below);
      renderer.setRenderTarget(null);
      lake.visible = true;
    }
    return {lake, mirror, amount: own.uHas};
  }

  /* Golden dust drifting up through the light. */
  function buildDust(count) {
    const spots = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      spots[i * 3] = (hash(i, 1) - .5) * 64;
      spots[i * 3 + 1] = hash(i, 2) * 26;
      spots[i * 3 + 2] = 14 + hash(i, 4) * 46;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(spots, 3));
    return new THREE.Points(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {uTime: {value: 0}, uSize: {value: 1}, uShow: {value: 1}},
      vertexShader: `uniform float uTime; uniform float uSize; varying float vOn;
        void main(){
          vec3 p = position;
          p.y = mod(p.y + uTime * (.35 + fract(p.x) * .5), 26.) + 1.;
          p.x += sin(uTime * .4 + p.z) * 1.4;
          vOn = (.35 + .65 * pow(.5 + .5 * sin(uTime * 1.7 + p.x * 3.), 2.)) * smoothstep(1., 5., p.y) * smoothstep(27., 18., p.y);
          vec4 v = modelViewMatrix * vec4(p, 1.);
          gl_PointSize = uSize * (.5 + fract(p.z * 7.)) * 130. / -v.z;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: 'uniform float uShow; varying float vOn; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(.80,1.,.42, smoothstep(.5, 0., d) * vOn * uShow * .8); }'
    }));
  }

  /* ---------- the world, shared by the home page and the portal ---------- */
  function buildWorld(canvas, small) {
    const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.4;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, .5, 900);
    const uniforms = {uDay: {value: 0}, uSun: {value: new THREE.Vector3(.16, .075, -1).normalize()}, uLamp: {value: new THREE.Vector3(0, -999, 0)}, uTime: {value: 0}};
    scene.environment = environment(renderer);
    const sky = buildSky(uniforms);
    scene.add(sky, buildTerrain(uniforms, small));
    const logo = buildEmblem(small), route = buildPath(small), birds = buildBirds(small ? 14 : 26);
    logo.emblem.position.set(0, 11, 38);
    scene.add(logo.emblem, route.group, birds.mesh);
    const key = new THREE.DirectionalLight(0xfff2e0, 1.5), rim = new THREE.DirectionalLight(0x9fd0ff, 2.2);
    key.position.set(-14, 18, 30);
    rim.position.set(12, 8, -30);
    scene.add(key, rim);
    const water = buildLake(uniforms, small), dust = buildDust(small ? 70 : 150);
    dust.material.uniforms.uSize.value = Math.min(devicePixelRatio || 1, 2);
    // the sun's glow behind the logo
    const halo = glow(46, 0x4aa0ff);
    halo.position.set(4, 1, -16);
    halo.material.opacity = .5;
    logo.emblem.add(halo);
    scene.add(water.lake, dust);
    return {renderer, scene, camera, uniforms, sky, logo, route, birds, water, dust, halo};
  }

  function idle(logo, spin) {
    logo.globe.rotation.y = spin * .25;
    const a = spin * .7;
    logo.comet.position.set(Math.cos(a) * 10.6, 0, Math.sin(a) * 9.2);
    logo.emblem.rotation.y = Math.sin(spin * .35) * .16;
    logo.emblem.position.y = 11 + Math.sin(spin * .8) * .25;
  }

  function waveFlags(markers, eye, spin) {
    for (const {userData: {flag}} of markers) {
      flag.rotation.y = .5 + Math.atan2(eye.x - HILL.x, eye.z - HILL.z);
      const wave = flag.geometry.attributes.position;
      for (let i = 0; i < wave.count; i++) wave.setZ(i, Math.sin(wave.getX(i) * 2.4 - spin * 5) * .14 * wave.getX(i));
      wave.needsUpdate = true;
    }
  }

  /* A quiet version for the portal and the small pages. view() names what to show:
     'emblem' is the logo before the hills, 'band' is a wide, shallow strip of the same scene,
     'hills' is that strip without the logo, and an empty name pauses it. Drawn at 30 frames a second to leave the computer free for work. */
  function backdrop({canvas, view, day}) {
    const {renderer, scene, camera, uniforms, sky, logo, route, birds, water, dust} = buildWorld(canvas, true);
    let width = 0, height = 0, before = 0, spin = 0, shown = true;
    const look = new THREE.Vector3(0, 9, 38);
    uniforms.uDay.value = day;
    route.traveller.scale.setScalar(6);
    function frame(delta) {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
      }
      spin += delta;
      idle(logo, spin);
      const shape = view();
      logo.emblem.visible = shape !== 'hills';
      if (shape !== 'emblem') {
        camera.fov = 17;
        camera.position.set(0, 12, 112);
        camera.lookAt(0, 13.5, 0);
        camera.clearViewOffset();
        // the logo stands on the right; on wide screens it leaves room for the date below the menu
        logo.emblem.position.x = Math.max(0, Math.tan(camera.fov * Math.PI / 360) * 74 * camera.aspect - (camera.aspect > 3 ? 30 : 13.5));
      } else {
        // beside the words or the form on wide screens, above them on tall ones
        const wide = camera.aspect > 1.2;
        const fit = (wide ? 34 : 12.4) / (Math.tan(19 * Math.PI / 180) * camera.aspect);
        camera.fov = 38;
        camera.position.set(Math.sin(spin * .2) * 2.5, 8.5, 38 + clamp(fit, 30, 84));
        camera.lookAt(look);
        const lift = camera.aspect < .6 ? .33 : camera.aspect < .95 ? .15 : 0;
        camera.setViewOffset(width, height, wide ? -.33 * width : 0, lift * height, width, height);
        logo.emblem.position.x = 0;
      }
      camera.updateProjectionMatrix();
      sky.position.copy(camera.position);
      // the light climbs the path again and again
      const reached = ease(clamp((spin % 16) / 13));
      route.lit.geometry.setDrawRange(0, Math.floor(reached * route.steps) * route.perStep);
      route.traveller.position.copy(route.curve.getPoint(reached)).y += .5;
      uniforms.uLamp.value.copy(route.traveller.position).y += 1.5;
      route.traveller.visible = Math.cos(.35 + reached * 5.75) > -.2;
      waveFlags(route.markers, camera.position, spin);
      birds.update(spin + 4);
      uniforms.uTime.value = dust.material.uniforms.uTime.value = spin;
      water.amount.value = shape === 'emblem' ? 1 : 0;
      if (shape === 'emblem') {
        const {offsetX, offsetY} = camera.view;
        water.mirror(renderer, scene, camera, look, offsetX / width, offsetY / height);
      }
      renderer.render(scene, camera);
    }
    function loop(now) {
      requestAnimationFrame(loop);
      if (!shown || !view() || !canvas.clientHeight || now - before < 30) return;
      frame(clamp((now - before) / 1000, .001, .05));
      before = now;
    }
    new IntersectionObserver(([entry]) => { shown = entry.isIntersecting; }).observe(canvas);
    requestAnimationFrame(loop);
  }

  /* ---------- the home page ---------- */
  function start({stage, canvas, calm, onStop, onReady}) {
    const small = matchMedia('(max-width:900px)').matches;
    let ratio = Math.min(devicePixelRatio || 1, small ? 1.75 : 2);
    const {renderer, scene, camera, uniforms, sky, logo, route, birds, water, dust, halo} = buildWorld(canvas, small);

    let width = 0, height = 0;
    function resize() {
      if (canvas.clientWidth === width && canvas.clientHeight === height) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
    }

    // Scroll position in the stage: 0 to 1 is the emblem, then one unit for each stop.
    const last = STOPS.length;
    const scrolled = () => {
      const box = stage.getBoundingClientRect();
      return clamp(-box.top / Math.max(1, box.height - height)) * (last + .35);
    };

    const eye = new THREE.Vector3(), look = new THREE.Vector3(), heroEye = new THREE.Vector3(), heroLook = new THREE.Vector3();
    function climbView(t) {
      const point = pathPoint(t), portrait = camera.aspect < .9;
      const outward = new THREE.Vector3(point.x - HILL.x, 0, point.z - HILL.z).normalize();
      const angle = Math.atan2(outward.x, outward.z), distance = mix(33, 20, t) * (portrait ? 1.25 : 1);
      const swing = angle - mix(.62, .3, t);
      eye.set(point.x + Math.sin(swing) * distance, point.y + mix(15, 3.2, t), point.z + Math.cos(swing) * distance);
      eye.y = Math.max(eye.y, heightAt(eye.x, eye.z) + 3);
      look.set(point.x, point.y + mix(1.5, 2.6, t), point.z);
    }

    const gold = color(0xc4f233), red = color(0xc4f233);
    // The opening: the sun comes up while the globe grows, the letters fly in and the orbit closes.
    let opening = scrolled() > .05 ? 9 : 0;
    const arrive = (from, length) => {
      const t = clamp((opening - from) / length) - 1;
      return 1 + 2.1 * t * t * t + 1.1 * t * t;  // lands with a slight overshoot
    };
    let place = scrolled(), pointerX = 0, pointerY = 0, tiltX = 0, tiltY = 0, spin = 0, stop = -2;
    function frame(time, delta) {
      resize();
      const target = scrolled();
      place += (target - place) * (calm ? 1 : 1 - Math.exp(-delta * 7));
      const portrait = camera.aspect < .9;

      // rest a little at every stop, move in between
      const whole = Math.floor(place), part = place - whole;
      const settled = Math.min(last, whole + ease(clamp((part - .12) / .76)));
      const leave = clamp(settled), climb = clamp(settled - 1, 0, last - 1);
      const from = Math.min(last - 2, Math.floor(climb));
      const along = mix(STOPS[from], STOPS[from + 1], climb - from);
      const day = clamp((settled - .6) / (last - .6));
      uniforms.uDay.value = ease(day);
      opening += delta;
      const dawn = ease(clamp(opening / 2.8));
      uniforms.uSun.value.set(.16, mix(mix(-.1, .085, dawn), .2, day), -1).normalize();
      halo.material.opacity = .5 * dawn;

      climbView(along);
      const fit = portrait ? 12.4 / (Math.tan(camera.fov * Math.PI / 360) * camera.aspect) : 38;
      heroEye.set(0, 8.5, 38 + Math.min(fit, 84));
      heroLook.set(0, 10.4, 38);
      heroEye.z += (1 - ease(clamp(opening / 3.2))) * 16;
      if (leave < 1) {
        // straight through the emblem, then turn towards the path
        const go = leave * leave * (3 - 2 * leave);
        eye.set(mix(heroEye.x, eye.x, Math.pow(go, 2.2)), mix(heroEye.y, eye.y, go), mix(heroEye.z, eye.z, go));
        look.lerpVectors(heroLook, look, Math.pow(go, 1.3));
        // keep looking ahead while passing the emblem
        look.z = Math.min(look.z, eye.z - 18);
      }
      if (!calm) {
        tiltX += (pointerX - tiltX) * .05;
        tiltY += (pointerY - tiltY) * .05;
      }
      camera.position.copy(eye);
      camera.position.x += tiltX * 1.4;
      camera.position.y += Math.max(-1, tiltY * .8);
      camera.lookAt(look);
      // move the subject off centre to leave room for the words
      const shiftX = portrait ? 0 : mix(-.225, -.17, leave) * width;
      const shiftY = portrait ? mix(.2, .17, leave) * height : 0;
      camera.setViewOffset(width, height, shiftX, shiftY, width, height);
      sky.position.copy(camera.position);

      // the emblem opens to let the camera through
      const open = ease(clamp((leave - .12) / .4));
      logo.emblem.visible = leave < .8;
      logo.letters.forEach((letter, i) => {
        const home = letter.userData.home, away = 1 - arrive(.5 + i * .22, 1.3);
        letter.position.set(
          home.x + (i - 1) * open * 16 + (i - 1) * away * 14,
          home.y + (i === 1 ? open * 15 : 0) + (i === 1 ? away * 16 : away * -4),
          home.z + open * 3 + away * 12);
        letter.rotation.set(i === 1 ? -open * 1.2 - away * 2.4 : 0, (i - 1) * (open * 1.3 + away * 2.6), 0);
        letter.scale.setScalar(clamp(1.15 - away, .001, 1));
      });
      logo.globe.scale.setScalar(Math.max(.001, (1 - open) * arrive(.1, 1.3)));
      const ring = arrive(1, 1.5);
      logo.orbit.scale.setScalar(Math.max(.001, ring * (1 + open * 1.4)));
      logo.orbit.rotation.set(.2 + (1 - ring) * 2.2, 0, .27 + (1 - ring) * 1.6);
      spin += delta;
      idle(logo, spin);
      logo.emblem.rotation.y += tiltX * .3;
      logo.emblem.rotation.x = -tiltY * .12;

      const reached = along * leave;
      route.lit.geometry.setDrawRange(0, Math.floor(reached * route.steps) * route.perStep);
      route.traveller.visible = leave > .75;
      route.traveller.position.copy(route.curve.getPoint(clamp(reached))).y += .5;
      uniforms.uLamp.value.copy(route.traveller.position).y += 1.5;
      for (const {userData: {flag, stop: at}} of route.markers) flag.material.color.copy(reached >= at - .03 ? gold : red);
      waveFlags(route.markers, eye, spin);
      birds.update(spin + 4);
      uniforms.uTime.value = dust.material.uniforms.uTime.value = spin;
      // the true reflection is only drawn while the logo stands over the lake
      const near = plain ? 0 : 1 - clamp(leave * 1.6);
      dust.material.uniforms.uShow.value = 1 - clamp(leave * 1.6);
      water.amount.value = near;
      if (near > 0) water.mirror(renderer, scene, camera, look, shiftX / width, shiftY / height);
      renderer.render(scene, camera);

      const now = Math.round(target) - 1;
      const at = Math.abs(target - Math.round(target)) < .44 || target > last ? Math.min(now, last - 1) : -1;
      if (at !== stop) onStop(stop = at);
    }

    if (!calm && matchMedia('(hover:hover) and (pointer:fine)').matches) addEventListener('pointermove', event => {
      pointerX = event.clientX / innerWidth * 2 - 1;
      pointerY = 1 - event.clientY / innerHeight * 2;
    }, {passive: true});

    // Draw only while the stage is on screen; use fewer pixels if the device can't keep up.
    let running = false, before = 0, slow = 0, counted = 0, plain = false;
    function loop(now) {
      if (!running) return;
      const elapsed = (now - before) / 1000;
      before = now;
      frame(now / 1000, clamp(elapsed, .001, .05));
      if (elapsed < .5 && ++counted > 10) {
        slow += elapsed > .03 ? 1 : 0;
        if (counted >= 60) {
          if (slow > 25 && ratio > .8) {
            ratio = Math.max(.8, ratio * .75);
            plain = true;  // and skip the drawn reflection
            width = 0;
          }
          counted = slow = 0;
        }
      }
      requestAnimationFrame(loop);
    }
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === running) return;
      running = entry.isIntersecting;
      before = performance.now();
      if (running) requestAnimationFrame(loop);
    }).observe(stage);

    canvas.addEventListener('webglcontextlost', () => { running = false; });
    frame(0, .016);
    onReady();
  }

  return {start, backdrop, environment, metal, flat};
})();
