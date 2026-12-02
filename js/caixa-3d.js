/* CAIXA 3D NEW LIFE
   Modelo 3D de verdade (three.js) montado com as texturas da própria foto do produto:
   a caixa é um bloco com profundidade e a bandeja com as ampolas fica guardada dentro.
   O cliente toca na caixa e a bandeja desliza para fora; outro toque guarda de volta.
   Arrastar gira o conjunto. Texturas geradas por scripts/separar-caixa-3d.py.
   Uso: BuyClubCaixa3D.mount(elemento, 'retatrutide60mg', { base: 'images/newlife/3d/' }) */
(function () {
  'use strict';
  var THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js';
  var threePromise = null;

  function loadThree() {
    if (window.THREE) return Promise.resolve(window.THREE);
    if (threePromise) return threePromise;
    threePromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = THREE_URL;
      s.async = true;
      s.onload = function () { window.THREE ? resolve(window.THREE) : reject(new Error('three')); };
      s.onerror = function () { threePromise = null; reject(new Error('three')); };
      document.head.appendChild(s);
    });
    return threePromise;
  }

  function loadTex(THREE, url) {
    return new Promise(function (resolve, reject) {
      new THREE.TextureLoader().load(url, function (t) {
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 4;
        resolve(t);
      }, undefined, reject);
    });
  }

  function shadowTexture(THREE) {
    var c = document.createElement('canvas');
    c.width = c.height = 256;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(128, 128, 4, 128, 128, 128);
    grad.addColorStop(0, 'rgba(15,23,42,0.38)');
    grad.addColorStop(0.55, 'rgba(15,23,42,0.12)');
    grad.addColorStop(1, 'rgba(15,23,42,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    var t = new THREE.CanvasTexture(c);
    return t;
  }

  var ease = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var easeOutBack = function (t) { var c1 = 1.2, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };

  function mount(el, name, opts) {
    opts = opts || {};
    var base = opts.base || 'images/newlife/3d/';
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (el.__nl3d) el.__nl3d.destroy();

    return loadThree().then(function (THREE) {
      return Promise.all([
        loadTex(THREE, base + name + '-frente.webp'),
        loadTex(THREE, base + name + '-lado.webp'),
        loadTex(THREE, base + name + '-bandeja.webp')
      ]).then(function (tx) { return build(THREE, tx[0], tx[1], tx[2]); });
    });

    function build(THREE, texFront, texSide, texTray) {
      var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0);
      var canvas = renderer.domElement;
      canvas.className = 'nl3d-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      el.appendChild(canvas);
      el.classList.add('is-3d');

      var scene = new THREE.Scene();
      var camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);

      // medidas (largura da frente da caixa = 1)
      var fi = texFront.image, ti = texTray.image;
      var BW = 1, BH = fi.height / fi.width, BD = 0.4;
      var TW = ti.width / fi.width * 0.97, TH = ti.height / fi.width * 0.97, TD = 0.3;
      var GAP = 0.06;
      var OPEN_W = TW + GAP + BW;

      var world = new THREE.Group();   // gira com o arrasto
      scene.add(world);

      // caixa: frente com a foto, laterais com a faixa holográfica, topo/fundo brancos
      var white = function (c) { return new THREE.MeshBasicMaterial({ color: c }); };
      var sideMat = new THREE.MeshBasicMaterial({ map: texSide, color: 0xe9ebef });
      var mouthMat = new THREE.MeshBasicMaterial({ color: 0xd9dce2 }); // lado de onde a bandeja sai
      var boxMats = [
        sideMat,                                          // +x
        mouthMat,                                         // -x
        white(0xf7f8fa),                                  // +y topo
        white(0xd5d8de),                                  // -y fundo
        new THREE.MeshBasicMaterial({ map: texFront }),   // +z frente
        white(0xeceef1)                                   // -z verso
      ];
      var box = new THREE.Mesh(new THREE.BoxGeometry(BW, BH, BD), boxMats);
      var boxEdges = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: 0xc9ced6, transparent: true, opacity: .55 }));
      box.add(boxEdges);
      world.add(box);

      // bandeja: foto na frente + casca de plástico transparente com profundidade
      var tray = new THREE.Group();
      var shell = new THREE.Mesh(new THREE.BoxGeometry(TW, TH, TD), new THREE.MeshBasicMaterial({ color: 0xf4f6f9, transparent: true, opacity: .32, depthWrite: false }));
      var shellEdges = new THREE.LineSegments(new THREE.EdgesGeometry(shell.geometry), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9 }));
      var backPlate = new THREE.Mesh(new THREE.PlaneGeometry(TW * .96, TH * .96), new THREE.MeshBasicMaterial({ color: 0xe8ebf0, transparent: true, opacity: .55, depthWrite: false }));
      backPlate.position.z = -TD / 2 + 0.01;
      var photo = new THREE.Mesh(new THREE.PlaneGeometry(TW, TH), new THREE.MeshBasicMaterial({ map: texTray, transparent: true, alphaTest: 0.04 }));
      photo.position.z = TD / 2 - 0.02;
      var photoMid = photo.clone(); // segunda camada para dar volume às ampolas
      photoMid.material = photo.material.clone();
      photoMid.material.opacity = .35;
      photoMid.position.z = 0;
      tray.add(backPlate, photoMid, shell, shellEdges, photo);
      world.add(tray);

      // sombra no chão
      var shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTexture(THREE), transparent: true, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = -BH / 2 - 0.005;
      world.add(shadow);

      // estado
      var open = false, t = 0, from = 0, animStart = 0, DUR = 1600;
      var yaw = 0, pitch = 0, dragYaw = 0, dragPitch = 0, startTime = performance.now();
      var running = true, visible = true, raf = 0;

      function layout(p) {
        // p: 0 fechada (bandeja dentro) .. 1 aberta (lado a lado)
        var p1 = clamp(p / .6, 0, 1), p2 = clamp((p - .45) / .55, 0, 1);
        var e1 = ease(p1), e2 = easeOutBack(p2);
        var outX = -(BW / 2 + TW / 2 + GAP);
        var trayX = lerp(0, outX, e1);
        var finalTray = -OPEN_W / 2 + TW / 2, finalBox = OPEN_W / 2 - BW / 2;
        box.position.x = lerp(0, finalBox, e2);
        tray.position.x = lerp(trayX, finalTray, e2);
        tray.position.y = -BH / 2 + TH / 2 + Math.sin(Math.PI * p1) * 0.05;
        tray.position.z = lerp(0, 0.05, e2);
        tray.rotation.y = Math.sin(Math.PI * p1) * 0.35 * (1 - e2);
        tray.visible = p > 0.001;
        shadow.scale.set(lerp(BW * 1.5, OPEN_W * 1.25, e2), lerp(BD * 2.6, BD * 2.2, e2), 1);
        shadow.position.x = lerp(0, 0, e2);
      }

      function fit() {
        var w = el.clientWidth || 300, h = el.clientHeight || 300;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        placeCamera(t);
      }
      // câmera aproxima com a caixa fechada e afasta para caber a bandeja saindo
      function placeCamera(p) {
        var p1 = clamp(p / .6, 0, 1), p2 = clamp((p - .45) / .55, 0, 1);
        var wide = BW + 2 * (TW + GAP);                 // bandeja totalmente para fora
        var need = lerp(BW * 1.75, lerp(wide * 1.08, OPEN_W * 1.22, ease(p2)), ease(Math.min(1, p1 * 1.4)));
        need = Math.max(need, BH * 1.75);
        var dist = (need / 2) / Math.tan(camera.fov * Math.PI / 360) / Math.min(camera.aspect, 1.3);
        camera.position.set(0, BH * .32, dist);
        camera.lookAt(0, -BH * .04, 0);
      }

      function frame(now) {
        raf = 0;
        if (!running) return;
        if (t !== (open ? 1 : 0)) {
          var k = clamp((now - animStart) / (reduce ? 1 : DUR), 0, 1);
          t = lerp(from, open ? 1 : 0, k);
          if (k >= 1) t = open ? 1 : 0;
        }
        layout(t);
        placeCamera(t);
        var time = (now - startTime) / 1000;
        var idle = reduce ? 0 : (open ? Math.sin(time * .7) * .12 : Math.sin(time * .9) * .42);
        var targetYaw = (open ? -0.18 : 0.35) + idle + dragYaw;
        var targetPitch = 0.12 + dragPitch;
        yaw += (targetYaw - yaw) * .08;
        pitch += (targetPitch - pitch) * .08;
        world.rotation.y = yaw;
        world.rotation.x = pitch;
        renderer.render(scene, camera);
        if (visible) raf = requestAnimationFrame(frame);
      }
      function kick() { if (!raf && running && visible) raf = requestAnimationFrame(frame); }

      function toggle() {
        open = !open;
        from = t;
        animStart = performance.now();
        el.classList.toggle('is-open', open);
        el.setAttribute('aria-pressed', String(open));
        kick();
      }

      // toque abre/fecha; arrastar gira
      var down = null;
      function onDown(e) { down = { x: e.clientX, y: e.clientY, yaw: dragYaw, pitch: dragPitch, moved: false }; if (canvas.setPointerCapture) try { canvas.setPointerCapture(e.pointerId); } catch (_) {} }
      function onMove(e) {
        if (!down) return;
        var dx = e.clientX - down.x, dy = e.clientY - down.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) down.moved = true;
        if (down.moved) {
          dragYaw = clamp(down.yaw + dx / 140, -1.1, 1.1);
          dragPitch = clamp(down.pitch + dy / 260, -.25, .45);
        }
      }
      function onUp() { if (down && !down.moved) toggle(); down = null; }
      function onKey(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', function () { down = null; });
      canvas.style.touchAction = 'pan-y';
      el.addEventListener('keydown', onKey);

      var ro = window.ResizeObserver ? new ResizeObserver(fit) : null;
      if (ro) ro.observe(el); else window.addEventListener('resize', fit);
      var io = window.IntersectionObserver ? new IntersectionObserver(function (en) { visible = en[0].isIntersecting; kick(); }) : null;
      if (io) io.observe(el);
      // para sozinho quando o card fecha (elemento sai da página)
      var mo = new MutationObserver(function () { if (!document.contains(el)) api.destroy(); });
      mo.observe(document.body, { childList: true, subtree: true });

      fit();
      layout(0);
      kick();

      var api = {
        toggle: toggle,
        destroy: function () {
          running = false;
          if (raf) cancelAnimationFrame(raf);
          if (ro) ro.disconnect();
          if (io) io.disconnect();
          mo.disconnect();
          el.removeEventListener('keydown', onKey);
          renderer.dispose();
          scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
          if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
          el.classList.remove('is-3d');
          el.__nl3d = null;
        }
      };
      el.__nl3d = api;
      return api;
    }
  }

  window.BuyClubCaixa3D = { mount: mount, loadThree: loadThree };
})();
