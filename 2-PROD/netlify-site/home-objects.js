/* The smaller 3D pieces of the home page: one object per service, product and course, and the branch map.
   One hidden renderer draws them all, and each picture is copied to its own canvas in the page,
   so they scroll exactly with the text. Needs three.js r134 and home-scene.js. */
window.NTSObjects = (function () {
  // South India's coast up to 17 degrees north, from Natural Earth (public domain): longitude, latitude.
  const COAST = [[82.3,17.0],[82.29,16.98],[82.28,16.94],[82.31,16.88],[82.35,16.83],[82.36,16.78],[82.34,16.71],[82.33,16.66],[82.26,16.56],[82.14,16.49],[81.76,16.33],[81.71,16.33],[81.4,16.37],[81.29,16.34],[81.24,16.26],[81.13,15.96],[81.03,15.88],[80.99,15.81],[80.98,15.76],[80.92,15.76],[80.87,15.78],[80.83,15.77],[80.78,15.87],[80.71,15.89],[80.65,15.9],[80.38,15.79],[80.29,15.71],[80.1,15.32],[80.05,15.07],[80.1,14.8],[80.16,14.58],[80.18,14.48],[80.17,14.35],[80.14,14.29],[80.11,14.21],[80.14,14.06],[80.23,13.86],[80.24,13.77],[80.25,13.69],[80.31,13.49],[80.26,13.52],[80.23,13.61],[80.16,13.71],[80.06,13.61],[80.11,13.53],[80.29,13.44],[80.34,13.36],[80.23,12.69],[80.14,12.45],[80.04,12.3],[79.98,12.24],[79.86,11.99],[79.77,11.69],[79.75,11.57],[79.79,11.45],[79.75,11.37],[79.69,11.31],[79.8,11.34],[79.84,11.27],[79.85,11.2],[79.85,10.77],[79.84,10.32],[79.76,10.3],[79.67,10.3],[79.59,10.31],[79.53,10.33],[79.39,10.31],[79.31,10.26],[79.25,10.18],[79.26,10.03],[79.0,9.68],[78.94,9.57],[78.92,9.45],[78.95,9.39],[79.02,9.33],[79.11,9.31],[79.27,9.28],[79.36,9.25],[79.41,9.19],[79.21,9.26],[78.98,9.27],[78.42,9.1],[78.27,8.99],[78.19,8.89],[78.14,8.66],[78.13,8.51],[78.06,8.38],[77.77,8.19],[77.59,8.13],[77.52,8.08],[77.3,8.15],[77.06,8.32],[76.97,8.41],[76.62,8.85],[76.55,8.9],[76.48,9.09],[76.47,9.16],[76.45,9.19],[76.42,9.21],[76.4,9.24],[76.33,9.45],[76.29,9.68],[76.24,9.93],[76.28,9.91],[76.34,9.83],[76.37,9.71],[76.38,9.54],[76.42,9.52],[76.46,9.54],[76.35,9.92],[76.25,10.02],[76.22,10.02],[76.2,10.09],[76.19,10.16],[76.2,10.2],[76.12,10.33],[76.1,10.4],[75.92,10.78],[75.84,11.06],[75.72,11.36],[75.65,11.47],[75.52,11.7],[75.42,11.81],[75.31,11.96],[75.23,12.02],[75.2,12.06],[74.94,12.56],[74.87,12.85],[74.8,12.98],[74.77,13.08],[74.68,13.51],[74.68,13.58],[74.67,13.67],[74.61,13.85],[74.5,14.05],[74.46,14.17],[74.47,14.22],[74.4,14.41],[74.38,14.49],[74.34,14.58],[74.28,14.65],[74.22,14.71],[74.09,14.9],[74.04,14.95],[73.95,15.07],[73.89,15.31],[73.8,15.4],[73.93,15.4],[73.85,15.48],[73.81,15.54],[73.77,15.57],[73.83,15.66],[73.73,15.66],[73.68,15.71],[73.61,15.87],[73.47,16.05],[73.45,16.15],[73.34,16.46],[73.27,17.0]];
  const BRANCHES = {Tirupati: [79.42, 13.63], Bengaluru: [77.75, 13.05], Nellore: [79.99, 14.44]};

  let paint;
  function materials() {
    const {metal, flat} = NTSScene;
    return {
      gold: metal(0xb4e22a, .25, .3), red: metal(0x5aa6f2, .3, .32), white: metal(0xf4f6ff, .25, .28),
      page: metal(0xe9e4f2, 0, .7), deep: metal(0x0f5cae, .35, .32), navy: metal(0x2f86e0, .4, .3), glow: flat(0xe3ff8a)
    };
  }
  function add(group, geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  function roundedBox(width, height, depth, radius = .14) {
    const w = width / 2 - radius, h = height / 2 - radius, shape = new THREE.Shape();
    shape.absarc(w, h, radius, 0, Math.PI / 2);
    shape.absarc(-w, h, radius, Math.PI / 2, Math.PI);
    shape.absarc(-w, -h, radius, Math.PI, Math.PI * 1.5);
    shape.absarc(w, -h, radius, Math.PI * 1.5, Math.PI * 2);
    const bevel = .05;
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: depth - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 6
    });
    geometry.translate(0, 0, -depth / 2 + bevel);
    return geometry;
  }
  function tube(point, radius, segments = 120, closed = false) {
    const points = Array.from({length: 60}, (_, i) => new THREE.Vector3(...point(i / (closed ? 60 : 59))));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), segments, radius, 14, closed);
  }

  // head and shoulders
  function person(clothes, skin, size) {
    const one = new THREE.Group();
    add(one, new THREE.SphereGeometry(.62, 28, 20), skin, 0, .95);
    add(one, new THREE.SphereGeometry(1.05, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2), clothes, 0, -.6).scale.set(1, .95, .6);
    one.scale.setScalar(size);
    return one;
  }

  /* Each builder fills a group about 4 units tall and may return a function that animates it. */
  const OBJECTS = {
    // a browser window that keeps writing its own code
    software(group) {
      group.scale.setScalar(1.16);
      add(group, roundedBox(3.7, 2.7, .26, .2), paint.deep);
      add(group, roundedBox(3.7, .5, .3, .2), paint.gold, 0, 1.12, .02);
      [paint.red, paint.white, paint.deep].forEach((material, i) => add(group, new THREE.SphereGeometry(.09, 16, 12), material, -1.55 + i * .28, 1.12, .2));
      const rows = [[0, 1.5], [.35, 2.1], [.35, 1.3], [.7, 1.7], [0, .9]].map(([indent, length], i) => {
        const geometry = roundedBox(1, .17, .12, .06);
        geometry.translate(.5, 0, 0);
        const row = add(group, geometry, [paint.gold, paint.white, paint.red, paint.white, paint.gold][i], -1.5 + indent, .56 - i * .38, .2);
        row.userData.length = length;
        return row;
      });
      return time => rows.forEach((row, i) => {
        const written = Math.min(1, Math.max(.04, (time * .9) % 8 - i * .7));
        row.scale.x = row.userData.length * written;
      });
    },
    // three gears, cut to fit each other
    custom(group) {
      group.scale.setScalar(.8);
      const gear = (teeth, material, x, y) => {
        const outer = teeth * .115 + .1, inner = outer - .24, shape = new THREE.Shape(), step = Math.PI * 2 / teeth;
        for (let i = 0; i < teeth; i++) for (const [part, radius] of [[-.32, inner], [-.18, outer], [.18, outer], [.32, inner]]) {
          const a = (i + part) * step;
          shape[i || part > -.3 ? 'lineTo' : 'moveTo'](Math.cos(a) * radius, Math.sin(a) * radius);
        }
        shape.holes.push(new THREE.Path().absarc(0, 0, inner * .42, 0, Math.PI * 2, true));
        const geometry = new THREE.ExtrudeGeometry(shape, {depth: .42, bevelThickness: .05, bevelSize: .04, bevelSegments: 2, curveSegments: 20});
        geometry.translate(0, 0, -.21);
        return add(group, geometry, material, x, y);
      };
      // centre distance = both pitch radii, so the teeth mesh
      const big = gear(14, paint.deep, -.62, -.75), pitch = teeth => teeth * .115 - .02;
      const place = (teeth, material, angle) => {
        const distance = pitch(14) + pitch(teeth), wheel = gear(teeth, material, -.62 + Math.cos(angle) * distance, -.75 + Math.sin(angle) * distance);
        // turn a gap towards the big gear's tooth
        wheel.userData = {teeth, start: angle + Math.PI + Math.PI / teeth + angle * 14 / teeth};
        return wheel;
      };
      const small = [place(9, paint.gold, .62), place(7, paint.red, 1.95)];
      return time => {
        big.rotation.z = time * .4;
        for (const wheel of small) wheel.rotation.z = wheel.userData.start - time * .4 * 14 / wheel.userData.teeth;
      };
    },
    // parts that come together into one finished product
    product(group) {
      group.scale.setScalar(1.12);
      const parts = [];
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
        const part = add(group, roundedBox(1.06, 1.06, 1.06, .12), x * y * z > 0 ? paint.deep : y > 0 ? paint.red : paint.gold);
        part.userData.way = new THREE.Vector3(x, y, z);
        parts.push(part);
      }
      add(group, new THREE.SphereGeometry(.62, 32, 24), paint.glow);
      return time => {
        const apart = .56 + .42 * Math.pow(.5 + .5 * Math.sin(time * .9), 2);
        for (const part of parts) part.position.copy(part.userData.way).multiplyScalar(apart);
      };
    },
    // course books, the top one opening and closing
    training(group) {
      const book = (material, width, turn) => {
        const one = new THREE.Group();
        for (const y of [-.24, .24]) add(one, roundedBox(width, 1.9, .09, .06), material, 0, y).rotation.x = Math.PI / 2;
        add(one, new THREE.BoxGeometry(width - .2, .4, 1.72), paint.page, .04);
        add(one, new THREE.BoxGeometry(.1, .54, 1.88), material, -width / 2 + .05);
        one.rotation.y = turn;
        group.add(one);
        return one;
      };
      const books = [book(paint.deep, 3, .12), book(paint.gold, 2.8, -.16), book(paint.red, 2.6, .1)];
      const cover = books[2].children[1], hinge = new THREE.Group();
      hinge.position.set(-1.3, .24, 0);
      cover.position.set(1.3, 0, 0);
      hinge.add(cover);
      books[2].add(hinge);
      const spark = add(group, new THREE.OctahedronGeometry(.3, 0), paint.glow);
      return time => {
        const open = .5 - .5 * Math.cos(time * .9);
        books.forEach((one, i) => { one.position.y = -1.15 + i * (.6 + open * .05); });
        hinge.rotation.z = open * .75;
        spark.position.set(.25, .75 + open * .75, 0);
        spark.scale.setScalar(.2 + open * .9);
        spark.rotation.y = time * 1.5;
      };
    },
    // an online class: the trainer on a laptop, with three students joining
    online(group) {
      group.scale.setScalar(1.08);
      const screen = new THREE.Group();
      screen.position.set(0, .5, -.75);
      screen.rotation.x = -.12;
      group.add(screen);
      add(screen, roundedBox(3.9, 2.6, .16, .16), paint.white);
      add(screen, roundedBox(3.6, 2.3, .1, .1), paint.deep, 0, 0, .08);
      const people = [person(paint.gold, paint.page, .62)];
      add(screen, roundedBox(2.3, 1.95, .08, .1), paint.navy, -.5, 0, .14);
      people[0].position.set(-.5, -.3, .3);
      [paint.red, paint.gold, paint.white].forEach((material, i) => {
        add(screen, roundedBox(.82, .57, .08, .07), paint.navy, 1.2, .69 - i * .69, .14);
        const one = person(material, paint.page, .2);
        one.position.set(1.2, .59 - i * .69, .22);
        people.push(one);
      });
      screen.add(...people);
      const base = add(group, roundedBox(4.1, 2.1, .16, .16), paint.white, 0, -.9, .42);
      base.rotation.x = -Math.PI / 2;
      add(group, roundedBox(3.5, 1, .04, .08), paint.deep, 0, -.81, .2).rotation.x = -Math.PI / 2;
      add(group, roundedBox(1.1, .5, .04, .08), paint.page, 0, -.81, 1.1).rotation.x = -Math.PI / 2;
      return time => people.forEach((one, i) => { one.rotation.z = Math.sin(time * 1.6 + i * 1.7) * .09; });
    },
    // a classroom: trainer at the board, students in front
    classroom(group) {
      group.scale.setScalar(1.05);
      add(group, roundedBox(3.9, 2.2, .14, .12), paint.gold, 0, .75, -.9);
      add(group, roundedBox(3.65, 1.95, .1, .08), paint.white, 0, .75, -.82);
      const lines = [1.5, 2, 1.2].map((length, i) => {
        const geometry = roundedBox(1, .15, .08, .05);
        geometry.translate(.5, 0, 0);
        const line = add(group, geometry, [paint.deep, paint.gold, paint.navy][i], -.5, 1.3 - i * .42, -.72);
        line.userData.length = length;
        return line;
      });
      const trainer = person(paint.red, paint.page, .5);
      trainer.position.set(-1.35, .05, -.3);
      group.add(trainer);
      const students = [-1.25, 0, 1.25].map((x, i) => {
        const one = person([paint.deep, paint.gold, paint.navy][i], paint.page, .42);
        one.position.set(x, -1.05, 1.05);
        group.add(one);
        return one;
      });
      add(group, roundedBox(4, .16, .6, .06), paint.gold, 0, -1.45, 1.1);
      return time => {
        lines.forEach((line, i) => { line.scale.x = line.userData.length * Math.min(1, Math.max(.05, (time * .7) % 7 - i * .9)); });
        trainer.rotation.y = Math.sin(time * .9) * .5;
        students.forEach((one, i) => { one.rotation.z = Math.sin(time * 1.3 + i * 2) * .06; });
      };
    },
    // a team's task board: one card keeps moving on to the next column
    project(group) {
      add(group, roundedBox(4.2, 3, .2, .18), paint.white);
      [-1.33, 0, 1.33].forEach((x, i) => {
        add(group, roundedBox(1.18, 2.6, .1, .1), paint.deep, x, 0, .12);
        add(group, roundedBox(.8, .15, .08, .05), [paint.red, paint.gold, paint.navy][i], x, 1.05, .2);
      });
      [[-1.33, .55, 'gold'], [-1.33, -.1, 'white'], [0, -.1, 'red'], [1.33, .55, 'white'], [1.33, -.1, 'gold']]
        .forEach(([x, y, material]) => add(group, roundedBox(.92, .5, .12, .08), paint[material], x, y, .22));
      const card = add(group, roundedBox(.92, .5, .14, .08), paint.gold);
      return time => {
        const step = (time * .3) % 2, move = Math.min(1, Math.max(0, (step % 1) * 2 - .5)), ease = move * move * (3 - 2 * move);
        card.position.set(-1.33 + (Math.floor(step) + ease) * 1.33, -.75, .26 + Math.sin(ease * Math.PI) * .7);
      };
    },
    // an internship certificate with its seal
    certificate(group) {
      add(group, roundedBox(4, 2.9, .12, .12), paint.gold);
      add(group, roundedBox(3.7, 2.6, .1, .06), paint.white, 0, 0, .06);
      [[2, .24, .75, 'deep'], [2.7, .1, .3, 'navy'], [2.7, .1, .05, 'navy'], [1.1, .1, -.75, 'navy']]
        .forEach(([width, height, y, material], i) => add(group, roundedBox(width, height, .06, .04), paint[material], i === 3 ? -.9 : 0, y, .13));
      const seal = new THREE.Group();
      seal.position.set(1, -.65, .24);
      for (const side of [-1, 1]) add(seal, roundedBox(.26, 1, .06, .04), paint.red, side * .17, -.55, -.04).rotation.z = side * .26;
      add(seal, new THREE.CylinderGeometry(.5, .5, .14, 14), paint.gold).rotation.x = Math.PI / 2;
      const star = add(seal, new THREE.OctahedronGeometry(.24, 0), paint.glow, 0, 0, .12);
      group.add(seal);
      return time => {
        star.rotation.z = time * .8;
        seal.scale.setScalar(1 + Math.max(0, Math.sin(time * 1.6)) * .08);
      };
    },
    // the final-year project: an idea above its written report
    report(group) {
      const sheets = [[.24, -.12, 'gold'], [.12, -.06, 'navy'], [0, 0, 'white']].map(([x, z, material]) => add(group, roundedBox(2.5, 3.1, .08, .1), paint[material], x - .6, -x - .2, z * 2));
      [[1.6, .2, .95], [1.8, .1, .5], [1.8, .1, .25], [1.2, .1, 0]].forEach(([width, height, y], i) => add(group, roundedBox(width, height, .06, .04), i ? paint.navy : paint.deep, -.6 - (1.8 - width) / 2, y - .2, .08));
      const bars = [.35, .6, .85].map((height, i) => {
        const geometry = roundedBox(.34, 1, .1, .04);
        geometry.translate(0, .5, 0);
        const bar = add(group, geometry, [paint.navy, paint.gold, paint.red][i], -1.2 + i * .52, -1.5, .1);
        bar.userData.height = height;
        return bar;
      });
      const bulb = new THREE.Group();
      add(bulb, new THREE.SphereGeometry(.62, 32, 24), paint.glow);
      add(bulb, new THREE.CylinderGeometry(.34, .27, .42, 24), paint.gold, 0, -.72);
      add(bulb, new THREE.CylinderGeometry(.2, .14, .16, 24), paint.deep, 0, -1);
      group.add(bulb);
      return time => {
        bars.forEach((bar, i) => { bar.scale.y = bar.userData.height * (.8 + .2 * Math.sin(time * 1.4 + i)); });
        bulb.position.set(1.35, .75 + Math.sin(time * 1.5) * .12, .45);
        sheets[0].rotation.z = -.04;
      };
    },
    // a demo class in the calendar, ready to play
    demo(group) {
      add(group, roundedBox(3, 3, .5, .3), paint.white, 0, -.1);
      add(group, roundedBox(3, .85, .56, .3), paint.gold, 0, 1.05);
      for (const x of [-.8, .8]) add(group, new THREE.TorusGeometry(.26, .08, 14, 32), paint.white, x, 1.55).rotation.y = Math.PI / 2;
      const button = new THREE.Group(), shape = new THREE.Shape();
      add(button, new THREE.CylinderGeometry(.82, .82, .22, 48), paint.deep).rotation.x = Math.PI / 2;
      shape.moveTo(-.26, -.42);
      shape.lineTo(.46, 0);
      shape.lineTo(-.26, .42);
      add(button, new THREE.ExtrudeGeometry(shape, {depth: .12, bevelThickness: .05, bevelSize: .05, bevelSegments: 3}), paint.white, 0, 0, .1);
      button.position.set(0, -.45, .36);
      group.add(button);
      const halo = add(group, new THREE.TorusGeometry(1, .035, 10, 60), paint.glow, 0, -.45, .34);
      return time => {
        button.scale.setScalar(1 + Math.sin(time * 2.4) * .05);
        halo.scale.setScalar(.88 + (time * .35 % 1) * .3);
      };
    },
    // an intern's badge on its strap
    intern(group) {
      const badge = new THREE.Group();
      for (const side of [-1, 1]) {
        const strap = add(badge, roundedBox(.2, 1.5, .06, .04), paint.navy, side * .36, 1.95, -.04);
        strap.rotation.z = side * -.48;
      }
      add(badge, roundedBox(.62, .3, .16, .08), paint.gold, 0, 1.28, .02);
      add(badge, roundedBox(2.3, 2.9, .2, .22), paint.white, 0, -.3);
      add(badge, roundedBox(2.3, .55, .24, .2), paint.gold, 0, .87);
      const face = person(paint.deep, paint.gold, .52);
      face.position.set(0, -.2, .2);
      badge.add(face);
      add(badge, roundedBox(1.5, .17, .08, .05), paint.deep, 0, -1, .12);
      add(badge, roundedBox(1, .12, .08, .05), paint.navy, 0, -1.34, .12);
      badge.position.y = -.25;
      group.add(badge);
      return time => { badge.rotation.z = Math.sin(time * 1.3) * .09; };
    },
    // an interview: a question being typed, and a good answer
    interview(group) {
      const bubble = (width, height, material, x, y, z, side) => {
        const one = new THREE.Group();
        add(one, roundedBox(width, height, .36, .34), material);
        const tail = add(one, new THREE.ConeGeometry(.3, .7, 4), material, side * (width / 2 - .6), -height / 2 - .15);
        tail.rotation.set(0, 0, Math.PI + side * .45);
        one.position.set(x, y, z);
        group.add(one);
        return one;
      };
      const question = bubble(3, 1.6, paint.deep, -.5, .85, 0, -1), answer = bubble(2.5, 1.35, paint.gold, .75, -.95, .5, 1);
      const dots = [-.7, 0, .7].map(x => add(question, new THREE.SphereGeometry(.19, 20, 14), paint.white, x, 0, .24));
      const tick = new THREE.Group();
      add(tick, roundedBox(.24, .6, .14, .06), paint.white, -.27, -.08).rotation.z = .8;
      add(tick, roundedBox(.24, 1.05, .14, .06), paint.white, .2, .08).rotation.z = -.62;
      tick.position.z = .24;
      answer.add(tick);
      return time => {
        dots.forEach((dot, i) => { dot.position.y = Math.max(0, Math.sin(time * 3.4 - i * .8)) * .24; });
        tick.scale.setScalar(.9 + .14 * Math.max(0, Math.sin(time * 1.7)));
      };
    },
    // Placewise: a graduation cap inside a readiness score that fills up
    placewise(group) {
      const track = add(group, new THREE.TorusGeometry(1.95, .1, 14, 120), paint.navy);
      const fill = new THREE.TorusGeometry(1.95, .2, 18, 160), segment = 6;
      // the ring's faces, reordered to run round the circle so the score can be drawn step by step
      const index = [], old = fill.index.array;
      for (let i = 0; i < 160; i++) for (let j = 0; j < 18; j++) for (let k = 0; k < segment; k++) index.push(old[(j * 160 + i) * segment + k]);
      fill.setIndex(index);
      const score = add(group, fill, paint.gold), tip = add(group, new THREE.SphereGeometry(.27, 24, 18), paint.glow);
      score.rotation.set(Math.PI, 0, -Math.PI / 2);  // from the top, clockwise
      track.position.z = -.05;
      const cap = new THREE.Group();
      add(cap, new THREE.CylinderGeometry(.66, .74, .62, 40), paint.red, 0, -.32);
      const board = add(cap, roundedBox(1.9, 1.9, .14, .06), paint.red, 0, .06);
      board.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
      add(cap, new THREE.SphereGeometry(.1, 16, 12), paint.gold, 0, .18);
      add(cap, tube(t => [t * 1.12, .17 - Math.max(0, t - .86) * 5.4, t * .3], .035, 50), paint.gold);
      add(cap, new THREE.ConeGeometry(.13, .4, 16), paint.gold, 1.12, -.72, .3);
      cap.rotation.x = .3;
      group.add(cap);
      return time => {
        const part = .12 + .76 * (.5 - .5 * Math.cos(Math.min(1, (time % 7) / 3.4) * Math.PI)), angle = Math.PI / 2 - part * Math.PI * 2;
        fill.setDrawRange(0, Math.floor(part * 160) * 18 * segment);
        tip.position.set(Math.cos(angle) * 1.95, Math.sin(angle) * 1.95, 0);
        cap.position.y = .12 + Math.sin(time * 1.3) * .1;
        cap.rotation.y = Math.sin(time * .7) * .5;
      };
    },
    // a hot cup of coffee
    java(group) {
      const profile = [[0, -1.3], [.82, -1.3], [1.0, -1.12], [1.32, .72], [1.4, .8], [1.3, .84], [1.18, .7], [.9, -.98], [0, -1.02]];
      add(group, new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 56), paint.red).material.side = THREE.DoubleSide;
      add(group, new THREE.CylinderGeometry(1.13, 1.13, .06, 48), NTSScene.metal(0x0b0b0c, 0, .18), 0, .48);
      add(group, new THREE.TorusGeometry(.56, .15, 16, 40, Math.PI * 1.15), paint.red, 1.18, -.14).rotation.z = -Math.PI * .56;
      add(group, new THREE.CylinderGeometry(1.95, 1.45, .16, 56), paint.white, 0, -1.4);
      const steam = [-.42, 0, .42].map((x, i) => {
        return add(group, tube(t => [Math.sin(t * 6 + i) * .16, t * 1.25, 0], .065, 40), paint.gold, x, 1.0 + (i === 1 ? .15 : 0));
      });
      return time => steam.forEach((wisp, i) => {
        wisp.rotation.y = time * 1.6 + i;
        wisp.scale.y = .85 + Math.sin(time * 1.7 + i * 2) * .15;
      });
    },
    // two pythons wound round each other
    python(group) {
      const snake = (material, phase) => {
        const at = t => {
          const a = t * Math.PI * 3.4 + phase, wide = .95 + Math.sin(t * Math.PI) * .25;
          return [Math.cos(a) * wide, (t - .5) * 3, Math.sin(a) * wide];
        };
        add(group, tube(at, .3, 160), material);
        const head = add(group, new THREE.SphereGeometry(.44, 28, 20), material, ...at(1));
        head.scale.set(1.15, .8, 1.15);
        add(group, new THREE.SphereGeometry(.3, 20, 14), material, ...at(0));
        const [x, y, z] = at(1), length = Math.hypot(x, z);
        for (const side of [-.24, .24]) {
          add(group, new THREE.SphereGeometry(.085, 12, 10), paint.white, x * 1.33 - z / length * side, y + .14, z * 1.33 + x / length * side);
        }
      };
      snake(paint.navy, 0);
      snake(paint.gold, Math.PI);
    },
    // four layers of one application
    mern(group) {
      const layers = [paint.navy, paint.white, paint.gold, paint.red].map((material, i) => {
        const layer = add(group, roundedBox(2.7, 2.7, .42, .4), material);
        layer.rotation.x = Math.PI / 2;
        layer.userData.level = i - 1.5;
        return layer;
      });
      return time => layers.forEach((layer, i) => {
        layer.position.y = layer.userData.level * (.78 + Math.sin(time * 1.1) * .16);
        layer.rotation.z = Math.sin(time * .6 + i * .5) * .25;
      });
    },
    // a bar chart with its trend line
    data(group) {
      add(group, roundedBox(3.6, .2, 1.7, .08), paint.white, 0, -1.55);
      const heights = [.9, 1.5, 1.2, 2.2], bars = heights.map((height, i) => {
        const geometry = roundedBox(.58, 1, .58, .08);
        geometry.translate(0, .5, 0);
        const bar = add(group, geometry, [paint.navy, paint.red, paint.navy, paint.gold][i], (i - 1.5) * .84, -1.44);
        return bar;
      });
      const dots = heights.map((_, i) => add(group, new THREE.SphereGeometry(.13, 18, 14), paint.glow, (i - 1.5) * .84, 0, .1));
      const lines = dots.slice(1).map(() => add(group, new THREE.CylinderGeometry(.045, .045, 1, 10), paint.glow));
      return time => {
        bars.forEach((bar, i) => {
          bar.scale.y = heights[i] * (1 + Math.sin(time * 1.3 + i * 1.4) * .13);
          dots[i].position.y = -1.44 + bar.scale.y + .42;
        });
        lines.forEach((line, i) => {
          const a = dots[i].position, b = dots[i + 1].position;
          line.position.lerpVectors(a, b, .5);
          line.scale.y = a.distanceTo(b);
          line.rotation.z = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2;
        });
      };
    },
    // a bug under the magnifying glass
    testing(group) {
      const bug = new THREE.Group();
      add(bug, new THREE.SphereGeometry(.5, 28, 20), paint.red).scale.set(.85, 1.1, .6);
      add(bug, new THREE.SphereGeometry(.26, 20, 14), paint.navy, 0, .6);
      for (const side of [-1, 1]) for (const y of [-.3, .02, .32]) {
        add(bug, new THREE.CylinderGeometry(.04, .04, .55, 8), paint.white, side * .58, y, 0).rotation.z = side * (1.25 + y * .8);
      }
      const lens = new THREE.Group();
      add(lens, new THREE.TorusGeometry(1.2, .16, 20, 64), paint.gold);
      const glass = NTSScene.metal(0xdcebfb, .2, .05, {transparent: true, opacity: .16});
      add(lens, new THREE.CylinderGeometry(1.14, 1.14, .06, 48), glass).rotation.x = Math.PI / 2;
      const handle = new THREE.Group();
      add(handle, new THREE.CylinderGeometry(.13, .13, .4, 20), paint.gold, 0, -1.48);
      add(handle, new THREE.CylinderGeometry(.2, .24, 1.35, 24), paint.navy, 0, -2.3);
      handle.rotation.z = .72;
      lens.add(handle);
      group.add(bug, lens);
      bug.position.set(-.35, .4, 0);
      return time => {
        lens.position.set(-.35 + Math.sin(time * .9) * .22, .4 + Math.cos(time * .7) * .16, .75);
        bug.rotation.z = Math.sin(time * 2.2) * .16;
      };
    },
    // the endless build and release loop
    devops(group) {
      const at = t => {
        const a = t * Math.PI * 2, d = 1 + Math.sin(a) ** 2;
        return [2.25 * Math.cos(a) / d, 2.5 * Math.sin(a) * Math.cos(a) / d, Math.sin(a) * .42];
      };
      add(group, tube(at, .27, 220, true), paint.navy);
      const boxes = [paint.gold, paint.red, paint.white, paint.gold, paint.red].map(material => add(group, roundedBox(.62, .62, .62, .1), material));
      return time => boxes.forEach((box, i) => {
        const t = (time * .07 + i / boxes.length) % 1, a = at(t), b = at((t + .01) % 1);
        box.position.set(...a);
        box.rotation.set(0, 0, Math.atan2(b[1] - a[1], b[0] - a[0]));
      });
    }
  };

  const project = ([longitude, latitude]) => [(longitude - 78.7) * .97 * 1.5, (latitude - 13.7) * 1.5];

  function buildMap(group) {
    const shape = new THREE.Shape(COAST.map(point => new THREE.Vector2(...project(point))));
    const land = new THREE.ExtrudeGeometry(shape, {depth: .5, bevelThickness: .05, bevelSize: .04, bevelSegments: 2});
    land.rotateX(-Math.PI / 2);
    add(group, land, NTSScene.metal(0x0d57a6, .3, .45), 0, -.55);
    const pins = {}, places = Object.entries(BRANCHES).map(([name, place]) => {
      const [x, y] = project(place), pin = new THREE.Group();
      add(pin, new THREE.ConeGeometry(.2, .85, 24), paint.gold, 0, .42).rotation.x = Math.PI;
      add(pin, new THREE.SphereGeometry(.34, 28, 20), paint.gold, 0, 1.0);
      add(pin, new THREE.SphereGeometry(.15, 18, 12), paint.white, 0, 1.0, .25);
      const ring = add(pin, new THREE.RingGeometry(.3, .37, 40), NTSScene.flat(0xc4f233, {transparent: true, side: THREE.DoubleSide}), 0, .03);
      ring.rotation.x = -Math.PI / 2;
      pin.position.set(x, 0, -y);
      pin.scale.setScalar(1.25);
      pin.userData = {ring};
      group.add(pin);
      pins[name] = pin;
      return pin;
    });
    const beads = [[0, 1], [0, 2], [1, 2]].map(([a, b], i) => {
      const from = places[a].position, to = places[b].position, lift = .7 + from.distanceTo(to) * .3;
      const at = t => [from.x + (to.x - from.x) * t, .08 + Math.sin(t * Math.PI) * lift, from.z + (to.z - from.z) * t];
      add(group, tube(at, .03, 60), paint.white);
      return {at, bead: add(group, new THREE.SphereGeometry(.1, 16, 12), paint.glow), offset: i * .33};
    });
    return {
      pins,
      animate(time) {
        places.forEach((pin, i) => {
          const beat = (time * .5 + i * .33) % 1;
          pin.userData.ring.scale.setScalar(1 + beat * 1.8);
          pin.userData.ring.material.opacity = 1 - beat;
          pin.position.y = Math.abs(Math.sin(time * 1.5 + i)) * .08;
        });
        for (const {at, bead, offset} of beads) bead.position.set(...at(.5 - .5 * Math.cos((time * .16 + offset) * Math.PI * 2)));
      }
    };
  }

  function start({cards, map, calm}) {
    const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
    renderer.outputEncoding = THREE.sRGBEncoding;
    const ratio = Math.min(devicePixelRatio || 1, 2), env = NTSScene.environment(renderer);
    paint = materials();

    const views = [];
    const newScene = () => {
      const scene = new THREE.Scene(), group = new THREE.Group();
      scene.environment = env;
      const key = new THREE.DirectionalLight(0xffffff, 1.7), rim = new THREE.DirectionalLight(0xcfe6ff, 1.2);
      key.position.set(-3, 6, 6);
      rim.position.set(5, 2, -4);
      scene.add(group, key, rim);
      return {scene, group};
    };
    function addView(canvas, view) {
      Object.assign(view, {canvas, pen: canvas.getContext('2d'), visible: false});
      views.push(view);
      new IntersectionObserver(([entry]) => {
        view.visible = entry.isIntersecting;
        if (view.visible) wake();
      }, {rootMargin: '80px'}).observe(canvas);
    }

    for (const card of cards) {
      const {scene, group} = newScene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 50);
      camera.position.set(0, 1.5, 10.2);
      camera.lookAt(0, .05, 0);
      const animate = OBJECTS[card.dataset.object](group), view = {scene, camera, turn: 0, speed: .35, near: false};
      card.addEventListener('pointerenter', () => { view.near = true; });
      card.addEventListener('pointerleave', () => { view.near = false; });
      view.update = (time, delta) => {
        view.speed += ((view.near ? 2.6 : .35) - view.speed) * .08;
        view.turn += view.speed * delta;
        // the wide, flat shapes swing instead of turning edge-on
        const flat = /data|testing|devops|software|custom|placewise|online|classroom|project|certificate|report|interview|demo|intern/.test(card.dataset.object);
        group.rotation.y = flat ? Math.sin(view.turn * 1.4) * .6 : view.turn;
        group.position.y = Math.sin(time * 1.1 + views.indexOf(view)) * .07;
        if (animate) animate(time);
      };
      addView(card.querySelector('canvas'), view);
    }

    if (map) {
      const canvas = map.querySelector('canvas'), {scene, group} = newScene(), camera = new THREE.PerspectiveCamera(32, 1, .1, 60);
      const {pins, animate} = buildMap(group), point = new THREE.Vector3();
      const labels = [...map.querySelectorAll('[data-pin]')];
      addView(canvas, {
        scene, camera,
        update(time) {
          // far enough back to show the whole coast on tall and wide canvases
          const back = Math.max(1, 1.16 / (canvas.clientWidth / canvas.clientHeight));
          camera.position.set(-.7, 18.5 * back, 1.6 + 13 * back);
          camera.lookAt(-.7, 0, 1.6);
          group.rotation.y = calm ? -.12 : Math.sin(time * .35) * .16 - .06;
          animate(time);
          camera.aspect = canvas.clientWidth / canvas.clientHeight;
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          group.updateMatrixWorld(true);
          for (const label of labels) {
            // Bengaluru is named on its left, the two eastern branches on the seaward side
            const west = label.dataset.pin === 'Bengaluru', apart = {Nellore: -14, Tirupati: 14}[label.dataset.pin] || 0;
            point.set(0, 1, 0).applyMatrix4(pins[label.dataset.pin].matrixWorld).project(camera);
            label.style.transform = `translate(${(point.x + 1) / 2 * canvas.clientWidth + (west ? -16 : 16)}px,${(1 - point.y) / 2 * canvas.clientHeight + apart}px) translate(${west ? -100 : 0}%,-50%)`;
          }
        }
      });
    }

    let running = false, before = 0;
    function draw(view, time, delta) {
      const width = Math.round(view.canvas.clientWidth * ratio), height = Math.round(view.canvas.clientHeight * ratio);
      if (!width || !height) return;
      if (view.canvas.width !== width || view.canvas.height !== height) {
        view.canvas.width = width;
        view.canvas.height = height;
      }
      view.camera.aspect = width / height;
      view.camera.updateProjectionMatrix();
      view.update(time, delta);
      // the shared drawing area only ever grows
      const size = renderer.getSize(new THREE.Vector2());
      if (size.x < width || size.y < height) renderer.setSize(Math.max(size.x, width), Math.max(size.y, height), false);
      const full = renderer.domElement.height;
      renderer.setViewport(0, 0, width, height);
      renderer.setScissor(0, 0, width, height);
      renderer.setScissorTest(true);
      renderer.render(view.scene, view.camera);
      view.pen.clearRect(0, 0, width, height);
      view.pen.drawImage(renderer.domElement, 0, full - height, width, height, 0, 0, width, height);
    }
    function loop(now) {
      const shown = views.filter(view => view.visible);
      running = shown.length > 0;
      if (!running) return;
      const delta = Math.min(.05, (now - before) / 1000);
      before = now;
      for (const view of shown) draw(view, now / 1000, delta);
      requestAnimationFrame(loop);
    }
    function wake() {
      if (running) return;
      running = true;
      before = performance.now();
      requestAnimationFrame(loop);
    }
  }

  return {start};
})();
