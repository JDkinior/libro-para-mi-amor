import * as THREE from 'three';
import type { AlbumPhoto } from '../config/albumPhotos';
import { renderPolaroidTexture } from '../textures/pageRenderer';
import type { SoundEngine } from '../audio/soundEngine';

interface AnimatedPolaroid {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  tapeMeshes: THREE.Mesh[];
  photo: AlbumPhoto;
  targetPos: THREE.Vector3;
  targetRotZ: number;
  delay: number;
  playedStickSound: boolean;
}

/**
 * Renders and animates Polaroid photos "pasting" themselves onto the open album page
 * with translucent washi tape strips and tap-to-zoom raycast support.
 */
export class AlbumOverlay3D {
  public readonly root = new THREE.Group();

  private items: AnimatedPolaroid[] = [];
  private elapsed = 0;
  private isActive = false;
  private readonly pageWidth: number;
  private readonly pageHeight: number;
  private readonly archFn: (u: number) => number;
  private readonly sound: SoundEngine;
  private readonly photoImageCache = new Map<string, HTMLImageElement | null>();

  constructor(
    pageWidth: number,
    pageHeight: number,
    archFn: (u: number) => number,
    sound: SoundEngine
  ) {
    this.pageWidth = pageWidth;
    this.pageHeight = pageHeight;
    this.archFn = archFn;
    this.sound = sound;
    this.root.visible = false;
  }

  private async loadPhotoImage(src?: string): Promise<HTMLImageElement | null> {
    if (!src) return null;
    if (this.photoImageCache.has(src)) {
      return this.photoImageCache.get(src) ?? null;
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.photoImageCache.set(src, img);
        resolve(img);
      };
      img.onerror = () => {
        this.photoImageCache.set(src, null);
        resolve(null);
      };
      img.src = src;
    });
  }

  public async showPhotos(
    photos: AlbumPhoto[],
    preloadedImages?: Map<string, HTMLImageElement | null>,
    instant = false
  ): Promise<void> {
    this.clear();
    if (photos.length === 0) return;

    this.root.visible = true;
    this.isActive = !instant;
    this.elapsed = 0;

    // 2x2 scrapbook grid coordinates on the right-hand page (u in [0, pageWidth], z in [-pageHeight/2, pageHeight/2])
    const slots: Array<{ u: number; z: number }> = [
      { u: this.pageWidth * 0.30, z: -this.pageHeight * 0.14 },
      { u: this.pageWidth * 0.72, z: -this.pageHeight * 0.12 },
      { u: this.pageWidth * 0.31, z: this.pageHeight * 0.22 },
      { u: this.pageWidth * 0.71, z: this.pageHeight * 0.23 },
    ];

    const cardW = 0.54;
    const cardH = 0.64;

    const loadedImages = await Promise.all(
      photos.map((p) => {
        if (preloadedImages && preloadedImages.has(p.id)) {
          return Promise.resolve(preloadedImages.get(p.id) ?? null);
        }
        return this.loadPhotoImage(p.src);
      })
    );

    photos.slice(0, 4).forEach((photo, idx) => {
      const slot = slots[idx];
      const uCenter = slot.u / this.pageWidth;
      const uHalf = (cardW * 0.5) / this.pageWidth;
      const maxArchUnderCard = Math.max(
        this.archFn(uCenter),
        this.archFn(Math.max(0, uCenter - uHalf)),
        this.archFn(Math.min(1, uCenter + uHalf))
      );
      const baseArchY = maxArchUnderCard + 0.014 + idx * 0.0018;

      const cardGroup = new THREE.Group();
      cardGroup.position.set(slot.u, baseArchY + 0.44, slot.z);

      // Soft drop shadow on page
      const shadowGeo = new THREE.PlaneGeometry(cardW * 1.04, cardH * 1.04);
      shadowGeo.rotateX(-Math.PI / 2);
      const shadowMat = new THREE.MeshBasicMaterial({
        color: 0x26120a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.position.set(slot.u + 0.012, baseArchY - 0.003, slot.z + 0.014);
      shadowMesh.rotation.y = THREE.MathUtils.degToRad(-photo.rotationDeg);
      this.root.add(shadowMesh);

      // Polaroid card mesh
      const cardGeo = new THREE.PlaneGeometry(cardW, cardH);
      cardGeo.rotateX(-Math.PI / 2);
      const tex = renderPolaroidTexture(photo, loadedImages[idx]);
      const cardMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.65,
        metalness: 0.02,
        transparent: true,
        opacity: 0,
      });
      const cardMesh = new THREE.Mesh(cardGeo, cardMat);
      cardMesh.renderOrder = 2;
      cardMesh.userData.albumPhoto = photo;
      cardGroup.add(cardMesh);

      // Two translucent washi tape strips at top-left & top-right corners
      const tapeGeo = new THREE.PlaneGeometry(0.15, 0.046);
      tapeGeo.rotateX(-Math.PI / 2);
      const tapeMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(photo.tapeColor.startsWith('rgba') ? '#e8c488' : photo.tapeColor),
        roughness: 0.45,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

      const tapeLeft = new THREE.Mesh(tapeGeo, tapeMat.clone());
      tapeLeft.position.set(-cardW * 0.34, 0.006, -cardH * 0.46);
      tapeLeft.rotation.y = 0.55;
      tapeLeft.scale.setScalar(0.01);
      tapeLeft.renderOrder = 5;

      const tapeRight = new THREE.Mesh(tapeGeo, tapeMat.clone());
      tapeRight.position.set(cardW * 0.34, 0.006, -cardH * 0.46);
      tapeRight.rotation.y = -0.58;
      tapeRight.scale.setScalar(0.01);
      tapeRight.renderOrder = 5;

      cardGroup.add(tapeLeft, tapeRight);

      const targetRotZ = THREE.MathUtils.degToRad(-photo.rotationDeg);
      cardGroup.rotation.y = targetRotZ;
      if (instant) {
        cardGroup.position.y = baseArchY;
        (cardMesh.material as THREE.MeshStandardMaterial).opacity = 1;
        (shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.16;
        for (const t of [tapeLeft, tapeRight]) {
          (t.material as THREE.MeshStandardMaterial).opacity = 0.82;
          t.scale.set(1, 1, 1);
        }
      }
      this.root.add(cardGroup);

      this.items.push({
        group: cardGroup,
        hitMesh: cardMesh,
        shadowMesh,
        tapeMeshes: [tapeLeft, tapeRight],
        photo,
        targetPos: new THREE.Vector3(slot.u, baseArchY, slot.z),
        targetRotZ,
        delay: 0.16 + idx * 0.42,
        playedStickSound: instant,
      });
    });
  }

  public replay(): void {
    this.elapsed = 0;
    for (const item of this.items) {
      item.playedStickSound = false;
      item.group.position.y = item.targetPos.y + 0.44;
      (item.hitMesh.material as THREE.MeshStandardMaterial).opacity = 0;
      (item.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0;
      for (const t of item.tapeMeshes) {
        (t.material as THREE.MeshStandardMaterial).opacity = 0;
        t.scale.setScalar(0.01);
      }
    }
  }

  public clear(): void {
    this.isActive = false;
    this.root.visible = false;
    for (const item of this.items) {
      (item.hitMesh.material as THREE.MeshStandardMaterial).map?.dispose();
      item.hitMesh.geometry.dispose();
      (item.hitMesh.material as THREE.Material).dispose();
      item.shadowMesh.geometry.dispose();
      (item.shadowMesh.material as THREE.Material).dispose();
      for (const t of item.tapeMeshes) {
        t.geometry.dispose();
        (t.material as THREE.Material).dispose();
      }
    }
    this.items = [];
    this.root.clear();
  }

  public getInteractableMeshes(): THREE.Mesh[] {
    return this.items.map((i) => i.hitMesh);
  }

  public update(dt: number): void {
    if (!this.isActive || this.items.length === 0) return;
    this.elapsed += dt;

    for (const item of this.items) {
      const localT = this.elapsed - item.delay;
      if (localT <= 0) continue;

      // Phase 1: Polaroid descends smoothly onto the parchment (0..0.46s)
      const dropDur = 0.46;
      const pDrop = Math.min(1, localT / dropDur);
      const easeDrop = 1 - Math.pow(1 - pDrop, 3);

      item.group.position.y = item.targetPos.y + (1 - easeDrop) * 0.44;
      item.group.rotation.z = (1 - easeDrop) * 0.14;
      item.group.rotation.x = (1 - easeDrop) * 0.12;
      (item.hitMesh.material as THREE.MeshStandardMaterial).opacity = Math.min(1, pDrop * 1.8);
      (item.shadowMesh.material as THREE.MeshBasicMaterial).opacity = easeDrop * 0.16;

      if (pDrop >= 1 && !item.playedStickSound) {
        item.playedStickSound = true;
        this.sound.playPhotoStick();
      }

      // Phase 2: Washi tape strips press down onto corners (0.42s..0.72s)
      const tapeStart = 0.42;
      const tapeDur = 0.24;
      const pTape = THREE.MathUtils.clamp((localT - tapeStart) / tapeDur, 0, 1);
      const easeTape = 1 - Math.pow(1 - pTape, 2);

      for (const tape of item.tapeMeshes) {
        (tape.material as THREE.MeshStandardMaterial).opacity = easeTape * 0.82;
        const s = 0.35 + easeTape * 0.65;
        tape.scale.set(s, 1, s);
      }
    }
  }
}
