/* Fixed portrait from the original artwork, with the notebook scroll animation. */
(() => {
  const canvas = document.querySelector('#character-canvas');
  const fallback = document.querySelector('.scene-fallback');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  } catch {
    fallback.hidden = false;
    return;
  }

  renderer.setClearColor(0x000000);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, .1, 30);
  camera.position.set(0, .83, 8);
  camera.lookAt(0, .48, 0);

  // The approved bitmap is presented at its original aspect ratio. The source
  // image is never distorted and the original PNG remains intact.
  const bodyWidth = 3.20;
  const bodyHeight = bodyWidth * 1024 / 1536;
  const bodyTop = .82;
  const z = -.44;
  const pixelsToWorld = bodyWidth / 1536;
  const worldX = pixel => (pixel - 768) * pixelsToWorld;
  const worldY = pixel => bodyTop - pixel * pixelsToWorld;

  const newCanvas = (width, height) => {
    const target = document.createElement('canvas');
    target.width = width;
    target.height = height;
    return target;
  };
  // Use the exact approved frontal portrait; no rotation or pointer listener.
  const headCanvas = newCanvas(1312, 1199);
  const headTexture = new THREE.CanvasTexture(headCanvas);
  headTexture.colorSpace = THREE.SRGBColorSpace;
  const head = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 2.0 * 1199 / 1312),
    new THREE.MeshBasicMaterial({ map: headTexture, transparent: true, depthWrite: false, alphaTest: .01 })
  );
  head.position.set(0, 1.14, z + .025);
  head.renderOrder = 3;
  scene.add(head);

  const complete = newCanvas(1536, 1024);
  const exposed = newCanvas(1536, 1024);
  const lidCanvas = newCanvas(850, 440);
  const completeTexture = new THREE.CanvasTexture(complete);
  const exposedTexture = new THREE.CanvasTexture(exposed);
  const lidTexture = new THREE.CanvasTexture(lidCanvas);
  for (const texture of [completeTexture, exposedTexture, lidTexture]) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  }
  const bodyMaterial = new THREE.MeshBasicMaterial({
    map: completeTexture, transparent: true, depthWrite: false, alphaTest: .015
  });
  const body = new THREE.Mesh(new THREE.PlaneGeometry(bodyWidth, bodyHeight), bodyMaterial);
  body.position.set(0, bodyTop - bodyHeight / 2, z);
  body.renderOrder = 1;
  scene.add(body);

  // The notebook's original lid is separated solely for the existing
  // scroll-controlled hinge. At rest the exact complete artwork is shown.
  const lidX = 337, lidY = 480, hingeY = 916;
  const hinge = new THREE.Group();
  hinge.position.set(worldX(768), worldY(hingeY), z + .012);
  const lidMaterial = new THREE.MeshBasicMaterial({
    map: lidTexture, transparent: true, depthWrite: false, alphaTest: .015,
    side: THREE.DoubleSide
  });
  const lid = new THREE.Mesh(
    new THREE.PlaneGeometry(lidCanvas.width * pixelsToWorld, lidCanvas.height * pixelsToWorld),
    lidMaterial
  );
  lid.position.set(worldX(lidX + lidCanvas.width / 2), (hingeY - lidY - lidCanvas.height / 2) * pixelsToWorld, 0);
  lid.renderOrder = 2;
  hinge.add(lid);
  scene.add(hinge);
  hinge.visible = false;

  const lidOutline = context => {
    context.beginPath();
    context.moveTo(351, 503);
    context.lineTo(376, 487);
    context.lineTo(1149, 487);
    context.lineTo(1175, 504);
    context.lineTo(1135, 902);
    context.lineTo(1125, 915);
    context.lineTo(413, 915);
    context.lineTo(400, 903);
    context.closePath();
  };

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    });
  }
  Promise.all([
    loadImage(window.HATICE_BODY),
    loadImage(window.MONSTER_REFERENCE),
    loadImage(window.HATICE_UNDERLAY),
    loadImage(window.HATICE_HEAD)
  ]).then(([original, monster, underlay, portrait]) => {
    const headCtx = headCanvas.getContext('2d');
    headCtx.drawImage(portrait, 0, 0, 1312, 1199);
    // Feather only skin at the neck join. The actual face, glasses and curls
    // are kept pixel-for-pixel from the supplied original image.
    const portraitPixels = headCtx.getImageData(0, 0, 1312, 1199);
    for (let y = 1015; y < 1130; y++) {
      for (let x = 475; x < 837; x++) {
        const i = (y * 1312 + x) * 4;
        const [r, g, b] = [portraitPixels.data[i], portraitPixels.data[i+1], portraitPixels.data[i+2]];
        if (r > 135 && g > 80 && r > g * 1.12 && g > b * 1.10) {
          const t = Math.max(0, Math.min(1, (y - 1015) / 52));
          const blend = t * t * (3 - 2 * t);
          portraitPixels.data[i+3] = Math.round(portraitPixels.data[i+3] * (1 - blend));
        }
      }
    }
    headCtx.putImageData(portraitPixels, 0, 0);
    headTexture.needsUpdate = true;

    const ctx = complete.getContext('2d');
    ctx.drawImage(original, 0, 0);

    // Cover only the green emblem with matching graphite material sampled from
    // the same original panel. Soft edges merge the patch into the lid.
    const patch = newCanvas(190, 160);
    const patchCtx = patch.getContext('2d');
    patchCtx.drawImage(original, 495, 606, 190, 160, 0, 0, 190, 160);
    const data = patchCtx.getImageData(0, 0, 190, 160);
    for (let y = 0; y < 160; y++) {
      for (let x = 0; x < 190; x++) {
        const edge = Math.min(x, y, 189 - x, 159 - y);
        data.data[(y * 190 + x) * 4 + 3] = Math.round(255 * Math.min(edge / 9, 1));
      }
    }
    patchCtx.putImageData(data, 0, 0);
    ctx.drawImage(patch, 674, 607);

    const logo = newCanvas(86, 74);
    const logoCtx = logo.getContext('2d');
    logoCtx.drawImage(monster, 258, 141, 86, 74, 0, 0, 86, 74);
    const logoPixels = logoCtx.getImageData(0, 0, 86, 74);
    for (let i = 0; i < logoPixels.data.length; i += 4) {
      const light = (logoPixels.data[i] + logoPixels.data[i + 1] + logoPixels.data[i + 2]) / 3;
      logoPixels.data[i] = logoPixels.data[i + 1] = logoPixels.data[i + 2] = 245;
      logoPixels.data[i + 3] = Math.round(Math.max(0, Math.min(255, (light - 49) * 255 / 200)));
    }
    logoCtx.putImageData(logoPixels, 0, 0);
    ctx.drawImage(logo, 696, 626, 144, 124);

    // Keep the texture-created lid at the exact original pixel coordinates.
    const lidCtx = lidCanvas.getContext('2d');
    lidCtx.save();
    lidCtx.translate(-lidX, -lidY);
    lidOutline(lidCtx);
    lidCtx.clip();
    lidCtx.drawImage(complete, 0, 0);
    lidCtx.restore();

    // The matching underlay eliminates the thin diagonal cutout edges.
    // Keep the original laptop base and lower details in the closing scene.
    const bodyCtx = exposed.getContext('2d');
    bodyCtx.drawImage(underlay, 0, 0, 1536, 1024);
    bodyCtx.drawImage(complete, 350, 915, 836, 82, 350, 915, 836, 82);

    for (const texture of [completeTexture, exposedTexture, lidTexture]) texture.needsUpdate = true;
    canvas.dataset.artwork = 'original';
  }).catch(() => { fallback.hidden = false; });

  const hero = document.querySelector('.hero-3d');
  const stage = document.querySelector('.stage');
  const clamp = (value, min = -1, max = 1) => Math.max(min, Math.min(max, value));
  let closed = 0, previous = performance.now(), width = 0, height = 0;
  function animate(now) {
    const dt = Math.min(.12, Math.max(0, (now - previous) / 1000));
    previous = now;
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      renderer.setSize(width, height, false);
      const aspect = width / Math.max(height, 1);
      const framing = 1.85;
      camera.left = -framing * Math.max(1, aspect);
      camera.right = -camera.left;
      camera.top = framing * Math.max(1, 1 / aspect);
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
    }
    const progress = clamp(-hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - stage.offsetHeight), 0, 1);
    closed += (progress - closed) * (1 - Math.exp(-dt * 12));
    if (Math.abs(progress - closed) < .001) closed = progress;
    const isMoving = closed > .002;
    if (bodyMaterial.map !== (isMoving ? exposedTexture : completeTexture)) {
      bodyMaterial.map = isMoving ? exposedTexture : completeTexture;
      bodyMaterial.needsUpdate = true;
    }
    hinge.visible = isMoving;
    hinge.rotation.x = -closed * (Math.PI / 2);
    renderer.render(scene, camera);
    canvas.dataset.renderer = 'three.js';
    canvas.dataset.yaw = '0.000';
    canvas.dataset.pitch = '0.000';
    canvas.dataset.scrollProgress = progress.toFixed(3);
    canvas.dataset.lidAngle = (-closed * Math.PI / 2).toFixed(3);
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
})();

