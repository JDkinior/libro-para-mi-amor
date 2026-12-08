import './style.css';
import * as THREE from 'three';
import { STORY_PAGES } from './config/storyData';
import { ALBUM_PHOTOS, type AlbumPhoto } from './config/albumPhotos';
import { SoundEngine } from './audio/soundEngine';
import { ensureFontsLoaded } from './textures/pageRenderer';
import { TableEnvironment } from './scene/environment';
import { StoryBook3D } from './scene/book3d';

// DOM Elements
const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
const preloader = document.getElementById('preloader') as HTMLDivElement;
const preloaderBar = document.getElementById('preloader-bar') as HTMLDivElement;

const coverPrompt = document.getElementById('cover-prompt') as HTMLDivElement;
const btnOpenBook = document.getElementById('btn-open-book') as HTMLButtonElement;
const btnCloseBook = document.getElementById('btn-close-book') as HTMLButtonElement;
const btnReplayAlbum = document.getElementById('btn-replay-album') as HTMLButtonElement;
const btnSound = document.getElementById('btn-sound') as HTMLButtonElement;
const iconSoundOn = document.getElementById('icon-sound-on') as unknown as SVGElement;
const iconSoundOff = document.getElementById('icon-sound-off') as unknown as SVGElement;

const bottomHud = document.getElementById('bottom-hud') as HTMLElement;
const btnPrev = document.getElementById('btn-prev') as HTMLButtonElement;
const btnNext = document.getElementById('btn-next') as HTMLButtonElement;
const pageLabel = document.getElementById('page-label') as HTMLSpanElement;
const swipeHint = document.getElementById('swipe-hint') as HTMLSpanElement;

const photoModal = document.getElementById('photo-modal') as HTMLDivElement;
const photoModalBackdrop = document.getElementById('photo-modal-backdrop') as HTMLDivElement;
const photoModalClose = document.getElementById('photo-modal-close') as HTMLButtonElement;
const polaroidImg = document.getElementById('polaroid-img') as HTMLImageElement;
const polaroidPlaceholder = document.getElementById('polaroid-placeholder') as HTMLDivElement;
const polaroidCaption = document.getElementById('polaroid-caption') as HTMLParagraphElement;
const polaroidDate = document.getElementById('polaroid-date') as HTMLParagraphElement;

// Three.js Scene & Renderer
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x16070b);
scene.fog = new THREE.FogExp2(0x16070b, 0.085);

const camera = new THREE.PerspectiveCamera(
  40,
  window.innerWidth / window.innerHeight,
  0.1,
  40
);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const sound = new SoundEngine();
const tableEnv = new TableEnvironment(scene, renderer);

const book = new StoryBook3D(scene, sound, {
  onOpenStateChanged(isOpen) {
    if (isOpen) {
      coverPrompt.classList.add('hidden');
      btnCloseBook.classList.remove('hidden');
      bottomHud.classList.remove('hidden');
    } else {
      coverPrompt.classList.remove('hidden');
      btnCloseBook.classList.add('hidden');
      btnReplayAlbum.classList.add('hidden');
      bottomHud.classList.add('hidden');
      closePhotoModal();
    }
  },
  onPageChanged(pageIndex, totalPages, pageKind) {
    btnPrev.disabled = false;
    btnPrev.setAttribute('aria-label', pageIndex === 0 ? 'Cerrar libro' : 'Página anterior');
    btnNext.disabled = pageIndex >= totalPages - 1;

    if (pageKind === 'story') {
      const roman = STORY_PAGES[pageIndex]?.roman ?? String(pageIndex + 1);
      pageLabel.textContent = `Página ${roman} de XIII`;
      swipeHint.textContent =
        pageIndex === 0 ? 'Desliza o usa las flechas' : 'Desliza para pasar de página';
      btnReplayAlbum.classList.add('hidden');
    } else if (pageKind === 'album') {
      const albumNum = pageIndex - STORY_PAGES.length + 1;
      pageLabel.textContent = `Álbum · Hoja ${albumNum}`;
      swipeHint.textContent = 'Toca una foto para ampliarla';
      btnReplayAlbum.classList.remove('hidden');
    } else {
      pageLabel.textContent = 'Dedicatoria Final';
      swipeHint.textContent = 'Feliz 9no mes ♥';
      btnReplayAlbum.classList.add('hidden');
    }
  },
});

// Camera Rig State
interface CameraPose {
  pos: THREE.Vector3;
  lookAt: THREE.Vector3;
}

let closedPose: CameraPose = {
  pos: new THREE.Vector3(-0.55, 2.35, 2.55),
  lookAt: new THREE.Vector3(-0.05, 0.22, -0.1),
};
let openPose: CameraPose = {
  pos: new THREE.Vector3(0, 3.1, 0.45),
  lookAt: new THREE.Vector3(0, 0.26, 0.04),
};

let camProgress = 0; // 0 = closed, 1 = open
const currentCamPos = new THREE.Vector3().copy(closedPose.pos);
const currentLookAt = new THREE.Vector3().copy(closedPose.lookAt);
let pointerNormX = 0;
let pointerNormY = 0;

function computeCameraTargets(): void {
  const aspect = window.innerWidth / window.innerHeight;
  const isPortrait = aspect < 0.85;
  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  const halfHFov = Math.atan(Math.tan(fovRad / 2) * aspect);

  if (isPortrait) {
    // Closed book establishing shot for mobile portrait (frames book + full candle)
    closedPose = {
      pos: new THREE.Vector3(-0.22, 2.58, 3.12),
      lookAt: new THREE.Vector3(-0.08, 0.26, -0.32),
    };

    // Open book reading shot: fit active right page ~88% of viewport width
    const halfW = (book.pageWidth / 2) / 0.88;
    const halfH = (book.pageHeight / 2) / 0.72;

    const distW = halfW / Math.tan(halfHFov);
    const distH = halfH / Math.tan(fovRad / 2);
    const dist = Math.max(distW, distH);

    const tiltRad = 0.13; // ~7.5 deg natural reading tilt
    openPose = {
      pos: new THREE.Vector3(0, 0.26 + dist * Math.cos(tiltRad), dist * Math.sin(tiltRad) + 0.04),
      lookAt: new THREE.Vector3(0, 0.26, 0.04),
    };
  } else {
    // Desktop / landscape framing: frame full open book + cozy table & candle
    closedPose = {
      pos: new THREE.Vector3(-0.72, 2.15, 2.72),
      lookAt: new THREE.Vector3(-0.26, 0.28, -0.18),
    };

    const halfW = book.coverWidth / 0.82;
    const halfH = (book.coverHeight / 2) / 0.70;
    const distW = halfW / Math.tan(halfHFov);
    const distH = halfH / Math.tan(fovRad / 2);
    const dist = Math.max(distW, distH);

    const tiltRad = 0.18;
    const centerOpenX = -book.pageWidth / 2;
    openPose = {
      pos: new THREE.Vector3(
        centerOpenX,
        0.24 + dist * Math.cos(tiltRad),
        dist * Math.sin(tiltRad) + 0.08
      ),
      lookAt: new THREE.Vector3(centerOpenX, 0.24, 0.08),
    };
  }
}

computeCameraTargets();
camera.position.copy(closedPose.pos);
camera.lookAt(closedPose.lookAt);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  computeCameraTargets();
});

// Preload fonts, story illustrations, and album photos
async function preloadAssets(): Promise<void> {
  const photosWithSrc = ALBUM_PHOTOS.filter((p) => Boolean(p.src));
  const total = STORY_PAGES.length + photosWithSrc.length + 1;
  let loaded = 0;
  const tick = () => {
    loaded++;
    const pct = Math.min(100, Math.round((loaded / total) * 100));
    preloaderBar.style.width = `${pct}%`;
  };

  await ensureFontsLoaded();
  tick();

  const imgMap = new Map<number, HTMLImageElement | null>();
  const albumImgMap = new Map<string, HTMLImageElement | null>();

  await Promise.all([
    ...STORY_PAGES.map(
      (page) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            imgMap.set(page.id, img);
            tick();
            resolve();
          };
          img.onerror = () => {
            imgMap.set(page.id, null);
            tick();
            resolve();
          };
          img.src = page.illustrationPath;
        })
    ),
    ...photosWithSrc.map(
      (photo) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            albumImgMap.set(photo.id, img);
            tick();
            resolve();
          };
          img.onerror = () => {
            albumImgMap.set(photo.id, null);
            tick();
            resolve();
          };
          img.src = photo.src!;
        })
    ),
  ]);

  book.setIllustrations(imgMap);
  book.setAlbumImages(albumImgMap);
  window.setTimeout(() => {
    preloader.classList.add('fade-out');
  }, 240);
}

void preloadAssets();

// Modal helpers for Polaroids
function openPhotoModal(photo: AlbumPhoto): void {
  polaroidCaption.textContent = photo.caption;
  polaroidDate.textContent = photo.date ?? '';

  if (photo.src) {
    polaroidImg.src = photo.src;
    polaroidImg.alt = photo.caption;
    polaroidImg.classList.remove('hidden');
    polaroidPlaceholder.classList.add('hidden');
    polaroidImg.onerror = () => {
      polaroidImg.classList.add('hidden');
      polaroidPlaceholder.classList.remove('hidden');
    };
  } else {
    polaroidImg.classList.add('hidden');
    polaroidPlaceholder.classList.remove('hidden');
  }

  photoModal.classList.remove('hidden');
}

function closePhotoModal(): void {
  photoModal.classList.add('hidden');
}

photoModalClose.addEventListener('click', closePhotoModal);
photoModalBackdrop.addEventListener('click', closePhotoModal);

// Sound toggle
btnSound.addEventListener('click', () => {
  sound.unlock();
  const muted = sound.toggleMute();
  iconSoundOn.classList.toggle('hidden', muted);
  iconSoundOff.classList.toggle('hidden', !muted);
});

// Book & HUD Controls
const handleOpenBook = () => {
  sound.unlock();
  book.openBook();
};

btnOpenBook.addEventListener('click', handleOpenBook);
btnCloseBook.addEventListener('click', () => book.closeBook());
btnPrev.addEventListener('click', () => book.turnPrev());
btnNext.addEventListener('click', () => book.turnNext());
btnReplayAlbum.addEventListener('click', () => book.replayAlbum());

// Pointer / Raycasting / Swipe Gestures
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();

let touchStartX = 0;
let touchStartY = 0;
let pointerDownTime = 0;

function updateRayFromClient(clientX: number, clientY: number): void {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
}

function handleTapAt(clientX: number, clientY: number): void {
  if (!photoModal.classList.contains('hidden')) return;
  updateRayFromClient(clientX, clientY);
  raycaster.setFromCamera(pointerNDC, camera);

  if (!book.getIsOpen()) {
    const hits = raycaster.intersectObject(book.getClosedCoverHitMesh(), false);
    if (hits.length > 0) {
      handleOpenBook();
    }
    return;
  }

  // Check if tapping a pasted Polaroid on an album page
  const photoMeshes = book.getAlbumPhotoMeshes();
  if (photoMeshes.length > 0) {
    const hits = raycaster.intersectObjects(photoMeshes, false);
    if (hits.length > 0) {
      const photo = hits[0].object.userData.albumPhoto as AlbumPhoto | undefined;
      if (photo) {
        openPhotoModal(photo);
      }
    }
  }
}

canvas.addEventListener('pointermove', (e) => {
  pointerNormX = (e.clientX / window.innerWidth) * 2 - 1;
  pointerNormY = (e.clientY / window.innerHeight) * 2 - 1;
});

canvas.addEventListener('pointerdown', (e) => {
  touchStartX = e.clientX;
  touchStartY = e.clientY;
  pointerDownTime = performance.now();
});

canvas.addEventListener('pointerup', (e) => {
  const dx = e.clientX - touchStartX;
  const dy = e.clientY - touchStartY;
  const elapsed = performance.now() - pointerDownTime;

  // Horizontal swipe
  if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
    if (!book.getIsOpen()) {
      if (dx < 0) {
        handleOpenBook();
      }
      return;
    }
    if (dx < 0) {
      book.turnNext();
    } else {
      book.turnPrev();
    }
    return;
  }

  // Tap
  if (Math.hypot(dx, dy) < 16 && elapsed < 450) {
    handleTapAt(e.clientX, e.clientY);
  }
});

// Keyboard support
window.addEventListener('keydown', (e) => {
  if (!photoModal.classList.contains('hidden')) {
    if (e.key === 'Escape') closePhotoModal();
    return;
  }
  if (!book.getIsOpen()) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleOpenBook();
    }
    return;
  }
  if (e.key === 'ArrowRight' || e.key === ' ') {
    e.preventDefault();
    book.turnNext();
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    book.turnPrev();
  } else if (e.key === 'Escape') {
    book.closeBook();
  }
});

// Main Render Loop
const clock = new THREE.Clock();

function animate(): void {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  tableEnv.update(elapsed);
  book.update(dt);

  // Smooth quintic camera transition between closed table view and open reading view
  const targetCam = book.getIsOpen() ? 1 : 0;
  if (Math.abs(camProgress - targetCam) > 0.0005) {
    const speed = 1.05;
    camProgress =
      camProgress < targetCam
        ? Math.min(1, camProgress + dt * speed)
        : Math.max(0, camProgress - dt * speed);
  }

  // Quintic smoothstep
  const t = camProgress;
  const ease = t * t * t * (t * (t * 6 - 15) + 10);

  currentCamPos.lerpVectors(closedPose.pos, openPose.pos, ease);
  currentLookAt.lerpVectors(closedPose.lookAt, openPose.lookAt, ease);

  // Gentle alive breathing & subtle parallax when closed
  const closedWeight = 1 - ease;
  const breatheX = Math.sin(elapsed * 0.65) * 0.03 * closedWeight;
  const breatheY = Math.cos(elapsed * 0.5) * 0.02 * closedWeight;
  const parallaxX = pointerNormX * 0.09 * closedWeight;
  const parallaxY = -pointerNormY * 0.05 * closedWeight;

  camera.position.set(
    currentCamPos.x + breatheX + parallaxX,
    currentCamPos.y + breatheY + parallaxY,
    currentCamPos.z
  );
  camera.lookAt(currentLookAt);

  renderer.render(scene, camera);
}

animate();
