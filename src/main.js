
import './style.css';
import * as THREE from 'three';
import {
  HandLandmarker,
  FilesetResolver
} from '@mediapipe/tasks-vision';

// ==========================================
// 1. THREE.JS SCENE SETUP
// ==========================================

const container = document.querySelector('#scene-container');

const scene = new THREE.Scene();
scene.background = new THREE.Color('#100b20');

const camera = new THREE.PerspectiveCamera(
  45,
  container.clientWidth / container.clientHeight,
  0.1,
  100
);

camera.position.set(0, 0, 6);

// Renderer
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: false
});

renderer.setSize(
  container.clientWidth,
  container.clientHeight
);

renderer.setPixelRatio(
  Math.min(window.devicePixelRatio, 2)
);

renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

container.appendChild(renderer.domElement);

// ==========================================
// 2. LIGHTING
// ==========================================

scene.add(new THREE.AmbientLight(0xffffff, 1.4));

const mainLight = new THREE.DirectionalLight(
  '#fff0ce',
  3
);

mainLight.position.set(3, 4, 5);
mainLight.castShadow = true;
scene.add(mainLight);

const purpleLight = new THREE.PointLight(
  '#9b5cff',
  25,
  15
);

purpleLight.position.set(-3, 1, 3);
scene.add(purpleLight);

// ==========================================
// 3. SATURN MAIN GROUP
// ==========================================

// Keeping the variable name "sphere"
// so hand tracking can control Saturn.

const sphere = new THREE.Group();
scene.add(sphere);

// ==========================================
// 4. CREATE SATURN TEXTURE
// ==========================================

const canvas = document.createElement('canvas');

canvas.width = 1024;
canvas.height = 512;

const ctx = canvas.getContext('2d');

// Golden base colour
const gradient = ctx.createLinearGradient(
  0, 0, 0, 512
);

gradient.addColorStop(0, '#b38b58');
gradient.addColorStop(0.2, '#e6c895');
gradient.addColorStop(0.4, '#c29a66');
gradient.addColorStop(0.6, '#f0d8a8');
gradient.addColorStop(0.8, '#b78c59');
gradient.addColorStop(1, '#e4c18a');

ctx.fillStyle = gradient;
ctx.fillRect(0, 0, 1024, 512);

// Saturn cloud bands
const bands = [
  [35, 25, '#e8d2a6'],
  [75, 18, '#98734e'],
  [115, 35, '#f1d9ad'],
  [165, 22, '#aa8054'],
  [205, 38, '#e8c58f'],
  [255, 20, '#98734f'],
  [295, 35, '#f1d6a2'],
  [345, 25, '#b18759'],
  [385, 40, '#e8c997'],
  [445, 22, '#a67b50']
];

bands.forEach(([y, height, color]) => {
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.65;
  ctx.fillRect(0, y, 1024, height);
});

ctx.globalAlpha = 1;

// Create texture
const saturnTexture = new THREE.CanvasTexture(canvas);

// ==========================================
// 5. SATURN PLANET
// ==========================================

const planetGeometry = new THREE.SphereGeometry(
  0.85,
  96,
  96
);

const planetMaterial = new THREE.MeshStandardMaterial({
  map: saturnTexture,
  roughness: 0.85,
  metalness: 0.05
});

const planet = new THREE.Mesh(
  planetGeometry,
  planetMaterial
);

planet.castShadow = true;
planet.receiveShadow = true;

sphere.add(planet);

// ==========================================
// 6. SATURN RINGS
// ==========================================

const rings = new THREE.Group();

const ringLayers = [
  {
    inner: 1.02,
    outer: 1.20,
    color: '#a9875c',
    opacity: 0.9
  },
  {
    inner: 1.22,
    outer: 1.42,
    color: '#e5cca0',
    opacity: 0.95
  },
  {
    inner: 1.44,
    outer: 1.60,
    color: '#aa875c',
    opacity: 0.85
  },
  {
    inner: 1.63,
    outer: 1.82,
    color: '#e4c99b',
    opacity: 0.8
  },
  {
    inner: 1.84,
    outer: 1.96,
    color: '#9b7952',
    opacity: 0.65
  }
];

ringLayers.forEach((layer) => {

  const geometry = new THREE.RingGeometry(
    layer.inner,
    layer.outer,
    128
  );

  const material = new THREE.MeshStandardMaterial({
    color: layer.color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: layer.opacity,
    roughness: 0.9,
    metalness: 0.05
  });

  const ring = new THREE.Mesh(
    geometry,
    material
  );

  rings.add(ring);

});

// Tilt the rings
rings.rotation.x = 1.15;
rings.rotation.y = 0.12;

sphere.add(rings);

// ==========================================
// 7. STARS BACKGROUND
// ==========================================

const starGeometry = new THREE.BufferGeometry();

const starPositions = [];

for (let i = 0; i < 500; i++) {

  starPositions.push(
    (Math.random() - 0.5) * 30,
    (Math.random() - 0.5) * 20,
    -5 - Math.random() * 15
  );

}

starGeometry.setAttribute(
  'position',
  new THREE.Float32BufferAttribute(
    starPositions,
    3
  )
);

const starMaterial = new THREE.PointsMaterial({
  color: '#ffffff',
  size: 0.035,
  transparent: true,
  opacity: 0.8
});

const stars = new THREE.Points(
  starGeometry,
  starMaterial
);

scene.add(stars);

// ==========================================
// 8. CAMERA AND UI ELEMENTS
// ==========================================

const video = document.querySelector('#webcam');

const cameraBtn = document.querySelector('#camera-btn');

const status = document.querySelector('#tracking-status');

const handCount = document.querySelector('#hand-count');

const gestureName = document.querySelector('#gesture-name');

const placeholder = document.querySelector('#camera-placeholder');

let handLandmarker = null;
let stream = null;

let tracking = false;
let lastVideoTime = -1;

let isPaused = false;

// ==========================================
// 9. MEDIAPIPE INITIALIZATION
// ==========================================

async function setupHandTracking() {

  status.textContent = 'Loading hand tracking...';

  const vision = await FilesetResolver.forVisionTasks(
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
  );

  handLandmarker = await HandLandmarker.createFromOptions(
    vision,
    {
      baseOptions: {
        modelAssetPath: '/hand_landmarker.task'
      },

      runningMode: 'VIDEO',

      numHands: 1,

      minHandDetectionConfidence: 0.5,

      minHandPresenceConfidence: 0.5,

      minTrackingConfidence: 0.5
    }
  );

  status.textContent = 'Hand tracking ready';

}

// ==========================================
// 10. CAMERA START BUTTON
// ==========================================

cameraBtn.addEventListener('click', async () => {

  try {

    cameraBtn.disabled = true;
    cameraBtn.textContent = 'Starting camera...';

    if (!handLandmarker) {
      await setupHandTracking();
    }

    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: 640,
        height: 480
      },
      audio: false
    });

    video.srcObject = stream;

    video.style.display = 'block';

    video.playsInline = true;

    await video.play();

    placeholder.style.display = 'none';

    tracking = true;

    cameraBtn.textContent = 'Camera Active';

    status.textContent = 'Show your hand';

    detectHands();

  } catch (error) {

    console.error('Camera error:', error);

    status.textContent = 'Camera or tracking error';

    cameraBtn.disabled = false;

    cameraBtn.textContent = 'Try Again';

  }

});

// ==========================================
// 11. HAND GESTURE DETECTION
// ==========================================

function distance(a, b) {

  return Math.hypot(
    a.x - b.x,
    a.y - b.y
  );

}

function detectHands() {

  if (!tracking) return;

  if (
    video.readyState >= 2 &&
    video.currentTime !== lastVideoTime
  ) {

    lastVideoTime = video.currentTime;

    const results = handLandmarker.detectForVideo(
      video,
      performance.now()
    );

    if (
      results.landmarks &&
      results.landmarks.length > 0
    ) {

      const landmarks = results.landmarks[0];

      handCount.textContent = '1';

      const wrist = landmarks[0];

      const thumbTip = landmarks[4];

      const indexTip = landmarks[8];

      // Finger positions
      const middleTip = landmarks[12];

      const ringTip = landmarks[16];

      const pinkyTip = landmarks[20];

      // Finger extension detection
      const fingersOpen = [
        distance(landmarks[8], wrist) >
          distance(landmarks[6], wrist),

        distance(landmarks[12], wrist) >
          distance(landmarks[10], wrist),

        distance(landmarks[16], wrist) >
          distance(landmarks[14], wrist),

        distance(landmarks[20], wrist) >
          distance(landmarks[18], wrist)
      ];

      const openFingers = fingersOpen.filter(Boolean).length;

      const pinchDistance = distance(
        thumbTip,
        indexTip
      );

      // OPEN PALM: RESET
      if (openFingers === 4 && pinchDistance > 0.12) {

        gestureName.textContent = 'Open Palm - Reset';

        sphere.rotation.set(0, 0, 0);

        camera.position.z = THREE.MathUtils.lerp(
          camera.position.z,
          6,
          0.15
        );

        isPaused = false;

      }

      // CLOSED FIST: PAUSE
      else if (openFingers === 0) {

        gestureName.textContent = 'Closed Fist - Pause';

        isPaused = true;

      }

      else {

        isPaused = false;

        // HAND MOVEMENT: ROTATION
        sphere.rotation.y = (wrist.x - 0.5) * 4;

        sphere.rotation.x = (wrist.y - 0.5) * 3;

        // PINCH: ZOOM OUT
        // SPREAD: ZOOM IN

        const zoom = THREE.MathUtils.mapLinear(
          THREE.MathUtils.clamp(
            pinchDistance,
            0.03,
            0.22
          ),
          0.03,
          0.22,
          7,
          3.5
        );

        camera.position.z = THREE.MathUtils.lerp(
          camera.position.z,
          zoom,
          0.12
        );

        gestureName.textContent =
          pinchDistance < 0.08
            ? 'Pinch - Zoom Out'
            : 'Hand Movement - Rotate';

      }

      status.textContent = 'Hand detected';

    } else {

      handCount.textContent = '0';

      gestureName.textContent = 'No hand detected';

      status.textContent = 'Show your hand';

    }

  }

  requestAnimationFrame(detectHands);

}

// ==========================================
// 12. ANIMATION LOOP
// ==========================================

function animate() {

  requestAnimationFrame(animate);

  if (!isPaused) {

    if (!tracking) {

      sphere.rotation.y += 0.004;

    }

    planet.rotation.y += 0.0015;

  }

  renderer.render(scene, camera);

}

animate();

// ==========================================
// 13. RESPONSIVE WINDOW
// ==========================================

window.addEventListener('resize', () => {

  const width = container.clientWidth;

  const height = container.clientHeight;

  camera.aspect = width / height;

  camera.updateProjectionMatrix();

  renderer.setSize(width, height);

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 2)
  );

});

console.log('GESTURE 3D - SATURN INITIALIZED');
