import * as THREE from 'three';
import {
  createLeatherCoverTextures,
  createPageEdgeTexture,
} from '../textures/materialTextures';
import {
  renderAlbumPageBaseTexture,
  renderAlbumPageWithPhotosTexture,
  renderBackOfPageTexture,
  renderDedicationPageTexture,
  renderInsideCoverTexture,
  renderStoryPageTexture,
} from '../textures/pageRenderer';
import { STORY_PAGES } from '../config/storyData';
import { ALBUM_PHOTOS, PHOTOS_PER_ALBUM_PAGE } from '../config/albumPhotos';
import { AlbumOverlay3D } from './albumAnimator';
import type { SoundEngine } from '../audio/soundEngine';

export type PageKind = 'story' | 'album' | 'dedication';

export interface BookCallbacks {
  onPageChanged?: (pageIndex: number, totalPages: number, pageKind: PageKind) => void;
  onOpenStateChanged?: (isOpen: boolean) => void;
}

/**
 * Natural open-book paper arch height from spine (u=0) to outer edge (u=1)
 */
export function pageArchY(u: number): number {
  return Math.sin(u * Math.PI) * 0.052 + (1 - Math.exp(-u * 6)) * 0.012;
}

export class StoryBook3D {
  public readonly root = new THREE.Group();

  // Physical dimensions in world units
  public readonly pageWidth = 1.48;
  public readonly pageHeight = 2.08;
  public readonly coverWidth = 1.56;
  public readonly coverHeight = 2.18;
  public readonly coverThickness = 0.042;
  public readonly totalPageThickness = 0.24;

  public readonly totalStoryPages = STORY_PAGES.length;
  public readonly totalAlbumPages = Math.max(
    1,
    Math.ceil(ALBUM_PHOTOS.length / PHOTOS_PER_ALBUM_PAGE)
  );
  public readonly totalPages = this.totalStoryPages + this.totalAlbumPages + 1;

  private isOpen = false;
  private openProgress = 0; // 0 = closed, 1 = open
  private targetOpenProgress = 0;

  private currentPageIndex = 0; // 0 .. totalPages - 1
  private isTurning = false;
  private turnDirection: 1 | -1 = 1;
  private turnProgress = 0;
  private pendingTargetPage = 0;

  private rightTopY = 0.286;
  private leftTopY = 0.081;

  private closedSpineGroup!: THREE.Group;
  private innerCreaseMesh!: THREE.Mesh;
  private frontCoverPivot!: THREE.Group;
  private closedHitMesh!: THREE.Mesh;

  private leftBlockMesh!: THREE.Mesh;
  private rightBlockMesh!: THREE.Mesh;
  private leftPageMesh!: THREE.Mesh;
  private rightPageMesh!: THREE.Mesh;
  private leftFanSheets: THREE.Mesh[] = [];
  private rightFanSheets: THREE.Mesh[] = [];

  private turningGroup!: THREE.Group;
  private turningFrontGeo!: THREE.BufferGeometry;
  private turningBackGeo!: THREE.BufferGeometry;
  private turningFrontMat!: THREE.MeshStandardMaterial;
  private turningBackMat!: THREE.MeshStandardMaterial;
  private turningShadowMesh!: THREE.Mesh;

  private readonly albumOverlay: AlbumOverlay3D;
  private readonly sound: SoundEngine;
  private readonly callbacks: BookCallbacks;

  private illustrationMap = new Map<number, HTMLImageElement | null>();
  private albumImageMap = new Map<string, HTMLImageElement | null>();
  private pageTextureCache = new Map<number, THREE.CanvasTexture>();
  private bakedAlbumTextureCache = new Map<number, THREE.CanvasTexture>();
  private visitedAlbumPages = new Set<number>();
  private backPageTexture!: THREE.CanvasTexture;
  private insideCoverTexture!: THREE.CanvasTexture;

  private readonly segU = 28;
  private readonly segV = 14;

  constructor(
    scene: THREE.Scene,
    sound: SoundEngine,
    callbacks: BookCallbacks = {}
  ) {
    this.sound = sound;
    this.callbacks = callbacks;

    // Center closed book at world x = 0 (spine at local x = 0)
    this.root.position.set(-this.pageWidth / 2, 0.008, 0);

    this.albumOverlay = new AlbumOverlay3D(
      this.pageWidth,
      this.pageHeight,
      pageArchY,
      this.sound
    );

    this.buildBookStructure();
    scene.add(this.root);
  }

  public setIllustrations(map: Map<number, HTMLImageElement | null>): void {
    this.illustrationMap = map;
    this.refreshStaticPages();
  }

  public setAlbumImages(map: Map<string, HTMLImageElement | null>): void {
    this.albumImageMap = map;
    for (const tex of this.bakedAlbumTextureCache.values()) {
      tex.dispose();
    }
    this.bakedAlbumTextureCache.clear();
  }

  private buildBookStructure(): void {
    const leather = createLeatherCoverTextures();
    const pageEdgeTex = createPageEdgeTexture();

    this.backPageTexture = renderBackOfPageTexture();
    this.insideCoverTexture = renderInsideCoverTexture();
    this.insideCoverTexture.center.set(0.5, 0.5);
    this.insideCoverTexture.rotation = Math.PI;

    const plainLeatherMat = new THREE.MeshStandardMaterial({
      map: leather.plainMap,
      bumpMap: leather.plainBump,
      bumpScale: 0.012,
      roughness: 0.68,
      metalness: 0.06,
    });

    const frontCoverMat = new THREE.MeshStandardMaterial({
      map: leather.frontMap,
      bumpMap: leather.frontBump,
      bumpScale: 0.018,
      roughnessMap: leather.frontRoughness,
      roughness: 0.85,
      metalness: 0.25,
    });

    const insideCoverMat = new THREE.MeshStandardMaterial({
      map: this.insideCoverTexture,
      roughness: 0.72,
      metalness: 0.08,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a64a,
      roughness: 0.26,
      metalness: 0.9,
    });

    // 1. Back Cover (fixed on table, flush with spine at x = -0.025)
    const backCoverGeo = new THREE.BoxGeometry(
      this.coverWidth,
      this.coverThickness,
      this.coverHeight
    );
    const backCover = new THREE.Mesh(backCoverGeo, plainLeatherMat);
    backCover.position.set(this.coverWidth / 2 - 0.025, this.coverThickness / 2, 0);
    backCover.castShadow = true;
    backCover.receiveShadow = true;
    this.root.add(backCover);
    this.addBrassCorners(backCover, this.coverWidth, this.coverThickness, this.coverHeight, brassMat);

    // 2. Curved Spine wrapping the -X edge cleanly from bottom cover to top cover
    this.closedSpineGroup = new THREE.Group();
    const spineH = this.coverThickness * 2 + this.totalPageThickness;
    const spineGeo = new THREE.CylinderGeometry(
      spineH / 2,
      spineH / 2,
      this.coverHeight,
      24,
      1,
      false,
      Math.PI,
      Math.PI
    );
    spineGeo.rotateX(Math.PI / 2);
    const spineMesh = new THREE.Mesh(spineGeo, plainLeatherMat);
    spineMesh.position.set(-0.025, spineH / 2, 0);
    spineMesh.castShadow = true;
    spineMesh.receiveShadow = true;
    this.closedSpineGroup.add(spineMesh);

    const ribGeo = new THREE.TorusGeometry(spineH / 2 + 0.004, 0.007, 10, 24, Math.PI);
    ribGeo.rotateZ(Math.PI / 2);
    for (let i = -2; i <= 2; i++) {
      const rib = new THREE.Mesh(ribGeo, brassMat);
      rib.position.set(-0.025, spineH / 2, i * 0.42);
      this.closedSpineGroup.add(rib);
    }

    // Top & bottom cloth headband/tailband strips to seal the closed binding
    const bandGeo = new THREE.BoxGeometry(0.06, spineH - 0.02, 0.02);
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x5c111e, roughness: 0.78 });
    for (const zSide of [-1, 1]) {
      const band = new THREE.Mesh(bandGeo, bandMat);
      band.position.set(-0.01, spineH / 2, zSide * (this.pageHeight / 2 + 0.005));
      this.closedSpineGroup.add(band);
    }
    this.root.add(this.closedSpineGroup);

    // Slim recessed inner binding crease visible only when book is open
    const creaseGeo = new THREE.BoxGeometry(0.05, 0.014, this.pageHeight);
    const creaseMat = new THREE.MeshStandardMaterial({
      color: 0x3b1219,
      roughness: 0.85,
      metalness: 0.04,
    });
    this.innerCreaseMesh = new THREE.Mesh(creaseGeo, creaseMat);
    this.innerCreaseMesh.position.set(0, this.coverThickness + 0.005, 0);
    this.innerCreaseMesh.receiveShadow = true;
    this.innerCreaseMesh.visible = false;
    this.root.add(this.innerCreaseMesh);

    // 3. Front Cover Pivot (hinged at spine x = -0.025)
    this.frontCoverPivot = new THREE.Group();
    const frontPivotY = this.coverThickness + this.totalPageThickness;
    this.frontCoverPivot.position.set(-0.025, frontPivotY, 0);
    this.root.add(this.frontCoverPivot);

    const frontCoverGeo = new THREE.BoxGeometry(
      this.coverWidth,
      this.coverThickness,
      this.coverHeight
    );
    const frontMaterials = [
      plainLeatherMat, // +x
      plainLeatherMat, // -x
      frontCoverMat,   // +y (top cover)
      insideCoverMat,  // -y (inside cover endpaper)
      plainLeatherMat, // +z
      plainLeatherMat, // -z
    ];
    const frontCoverMesh = new THREE.Mesh(frontCoverGeo, frontMaterials);
    frontCoverMesh.position.set(this.coverWidth / 2, this.coverThickness / 2, 0);
    frontCoverMesh.castShadow = true;
    frontCoverMesh.receiveShadow = true;
    this.frontCoverPivot.add(frontCoverMesh);
    this.closedHitMesh = frontCoverMesh;
    this.addBrassCorners(
      frontCoverMesh,
      this.coverWidth,
      this.coverThickness,
      this.coverHeight,
      brassMat
    );

    // 4. Satin crimson bookmark ribbon emerging at bottom edge
    const ribbonGeo = new THREE.BoxGeometry(0.055, 0.005, 0.52);
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0x8d1628,
      roughness: 0.48,
      metalness: 0.08,
    });
    const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbon.position.set(this.pageWidth * 0.62, this.coverThickness + 0.004, this.pageHeight / 2 + 0.16);
    ribbon.rotation.y = 0.08;
    ribbon.castShadow = true;
    this.root.add(ribbon);

    // 5. Right & Left Stacked Page Blocks
    const edgeMat = new THREE.MeshStandardMaterial({
      map: pageEdgeTex,
      roughness: 0.88,
    });
    const creamBlockTopMat = new THREE.MeshStandardMaterial({
      color: 0xf4ebd6,
      roughness: 0.9,
    });

    const blockGeo = new THREE.BoxGeometry(this.pageWidth, 1, this.pageHeight);
    const blockMats = [edgeMat, edgeMat, creamBlockTopMat, creamBlockTopMat, edgeMat, edgeMat];

    this.rightBlockMesh = new THREE.Mesh(blockGeo, blockMats);
    this.rightBlockMesh.castShadow = true;
    this.rightBlockMesh.receiveShadow = true;
    this.root.add(this.rightBlockMesh);

    this.leftBlockMesh = new THREE.Mesh(blockGeo, blockMats);
    this.leftBlockMesh.castShadow = true;
    this.leftBlockMesh.receiveShadow = true;
    this.leftBlockMesh.visible = false;
    this.root.add(this.leftBlockMesh);

    // 6. Static Curved Active Right Page & Left Resting Page
    const rightGeo = this.createArchedPageGeometry('right');
    const rightMat = new THREE.MeshStandardMaterial({
      map: this.backPageTexture,
      roughness: 0.82,
      metalness: 0.02,
    });
    this.rightPageMesh = new THREE.Mesh(rightGeo, rightMat);
    this.rightPageMesh.receiveShadow = true;
    this.root.add(this.rightPageMesh);

    const leftGeo = this.createArchedPageGeometry('left');
    const leftMat = new THREE.MeshStandardMaterial({
      map: this.backPageTexture,
      roughness: 0.82,
      metalness: 0.02,
    });
    this.leftPageMesh = new THREE.Mesh(leftGeo, leftMat);
    this.leftPageMesh.receiveShadow = true;
    this.leftPageMesh.visible = false;
    this.root.add(this.leftPageMesh);

    // 6b. Stepped fan of stacked pages on left & right so turned pages visibly group
    const fanSheetMat = new THREE.MeshStandardMaterial({
      color: 0xf0e4ca,
      roughness: 0.88,
      metalness: 0.01,
    });
    for (let s = 0; s < 7; s++) {
      const lSheet = new THREE.Mesh(leftGeo, fanSheetMat);
      lSheet.receiveShadow = true;
      lSheet.visible = false;
      this.leftFanSheets.push(lSheet);
      this.root.add(lSheet);

      const rSheet = new THREE.Mesh(rightGeo, fanSheetMat);
      rSheet.receiveShadow = true;
      rSheet.visible = false;
      this.rightFanSheets.push(rSheet);
      this.root.add(rSheet);
    }

    // 7. Album Overlay (attached to right page coordinate space)
    this.root.add(this.albumOverlay.root);

    // 8. Turning Page Dual-Face Mesh + Dynamic Shadow
    this.turningGroup = new THREE.Group();
    this.turningGroup.visible = false;

    this.turningFrontGeo = this.createTurningFaceGeometry('front');
    this.turningBackGeo = this.createTurningFaceGeometry('back');

    this.turningFrontMat = new THREE.MeshStandardMaterial({
      map: this.backPageTexture,
      roughness: 0.8,
      metalness: 0.02,
    });
    this.turningBackMat = new THREE.MeshStandardMaterial({
      map: this.backPageTexture,
      roughness: 0.8,
      metalness: 0.02,
    });

    const turnFrontMesh = new THREE.Mesh(this.turningFrontGeo, this.turningFrontMat);
    const turnBackMesh = new THREE.Mesh(this.turningBackGeo, this.turningBackMat);
    turnFrontMesh.castShadow = true;
    turnBackMesh.castShadow = true;
    this.turningGroup.add(turnFrontMesh, turnBackMesh);

    const shadowGeo = new THREE.PlaneGeometry(this.pageWidth * 0.9, this.pageHeight * 0.96);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x1c0d07,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    this.turningShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.turningGroup.add(this.turningShadowMesh);

    this.root.add(this.turningGroup);

    this.updateBlockHeights();
  }

  private addBrassCorners(
    parent: THREE.Mesh,
    w: number,
    t: number,
    h: number,
    mat: THREE.Material
  ): void {
    const cornerSize = 0.14;
    const cornerGeo = new THREE.BoxGeometry(cornerSize, t + 0.008, cornerSize);
    const offsets: Array<[number, number]> = [
      [w / 2 - cornerSize / 2 + 0.004, h / 2 - cornerSize / 2 + 0.004],
      [w / 2 - cornerSize / 2 + 0.004, -h / 2 + cornerSize / 2 - 0.004],
    ];
    for (const [cx, cz] of offsets) {
      const corner = new THREE.Mesh(cornerGeo, mat);
      corner.position.set(cx, 0, cz);
      parent.add(corner);
    }
  }

  private createArchedPageGeometry(side: 'left' | 'right'): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    const cols = this.segU + 1;
    const rows = this.segV + 1;
    const positions = new Float32Array(cols * rows * 3);
    const uvs = new Float32Array(cols * rows * 2);
    const indices: number[] = [];

    for (let j = 0; j < rows; j++) {
      const v = j / this.segV;
      const z = (v - 0.5) * this.pageHeight;

      for (let i = 0; i < cols; i++) {
        const u = i / this.segU;
        const idx = j * cols + i;

        const x = side === 'right' ? u * this.pageWidth : -u * this.pageWidth;
        const y = pageArchY(u);

        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = z;

        uvs[idx * 2] = side === 'right' ? u : 1 - u;
        uvs[idx * 2 + 1] = 1 - v;
      }
    }

    for (let j = 0; j < this.segV; j++) {
      for (let i = 0; i < this.segU; i++) {
        const v00 = j * cols + i;
        const v10 = v00 + 1;
        const v01 = v00 + cols;
        const v11 = v01 + 1;

        if (side === 'right') {
          indices.push(v00, v01, v10);
          indices.push(v10, v01, v11);
        } else {
          indices.push(v00, v10, v01);
          indices.push(v10, v11, v01);
        }
      }
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private createTurningFaceGeometry(face: 'front' | 'back'): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    const cols = this.segU + 1;
    const rows = this.segV + 1;
    const positions = new Float32Array(cols * rows * 3);
    const uvs = new Float32Array(cols * rows * 2);
    const indices: number[] = [];

    for (let j = 0; j < rows; j++) {
      const v = j / this.segV;
      for (let i = 0; i < cols; i++) {
        const u = i / this.segU;
        const idx = j * cols + i;
        uvs[idx * 2] = face === 'front' ? u : 1 - u;
        uvs[idx * 2 + 1] = 1 - v;
      }
    }

    for (let j = 0; j < this.segV; j++) {
      for (let i = 0; i < this.segU; i++) {
        const v00 = j * cols + i;
        const v10 = v00 + 1;
        const v01 = v00 + cols;
        const v11 = v01 + 1;

        if (face === 'front') {
          indices.push(v00, v01, v10);
          indices.push(v10, v01, v11);
        } else {
          indices.push(v00, v10, v01);
          indices.push(v10, v11, v01);
        }
      }
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  private deformTurningSheet(t: number): void {
    const cols = this.segU + 1;
    const rows = this.segV + 1;
    const fPos = this.turningFrontGeo.getAttribute('position') as THREE.BufferAttribute;
    const bPos = this.turningBackGeo.getAttribute('position') as THREE.BufferAttribute;
    const fArr = fPos.array as Float32Array;
    const bArr = bPos.array as Float32Array;

    const spineY = THREE.MathUtils.lerp(this.rightTopY, this.leftTopY, t);
    const angle = t * Math.PI;
    const sinT = Math.sin(t * Math.PI);
    const archWeight = Math.abs(Math.cos(angle));

    for (let j = 0; j < rows; j++) {
      const v = j / this.segV;
      const z = (v - 0.5) * this.pageHeight;

      for (let i = 0; i < cols; i++) {
        const u = i / this.segU;
        const idx = (j * cols + i) * 3;

        // Thumb-peel corner lag: outer/bottom edge lifts and bends gracefully first
        const cornerLag = sinT * (0.28 * u + 0.16 * (1 - v) * u);
        const localAngle = THREE.MathUtils.clamp(angle - cornerLag, 0, Math.PI);

        const r = u * this.pageWidth;
        const nx = Math.cos(localAngle);
        const ny = Math.sin(localAngle);
        const ux = -Math.sin(localAngle);
        const uy = Math.cos(localAngle);

        const curl = Math.sin(u * Math.PI) * sinT * 0.25;
        const lift = sinT * 0.048 * u;
        const arch = pageArchY(u) * archWeight;

        const px = r * nx + curl * ux;
        const py = spineY + r * ny + curl * uy + arch + lift;

        fArr[idx] = px;
        fArr[idx + 1] = py;
        fArr[idx + 2] = z;

        // Dual-face offset along normal (-0.0014) prevents z-fighting completely
        bArr[idx] = px - ux * 0.0014;
        bArr[idx + 1] = py - uy * 0.0014;
        bArr[idx + 2] = z;
      }
    }

    fPos.needsUpdate = true;
    bPos.needsUpdate = true;
    this.turningFrontGeo.computeVertexNormals();
    this.turningBackGeo.computeVertexNormals();

    // Update moving shadow beneath turning page
    this.turningShadowMesh.position.set(
      Math.cos(angle) * (this.pageWidth * 0.45),
      Math.max(this.rightTopY, this.leftTopY) + 0.002,
      0
    );
    (this.turningShadowMesh.material as THREE.MeshBasicMaterial).opacity = sinT * 0.18;
  }

  private isAlbumPageIndex(pageIndex: number): boolean {
    return (
      pageIndex >= this.totalStoryPages &&
      pageIndex < this.totalStoryPages + this.totalAlbumPages
    );
  }

  private getBakedAlbumPageTexture(pageIndex: number): THREE.CanvasTexture {
    const cached = this.bakedAlbumTextureCache.get(pageIndex);
    if (cached) return cached;

    const albumIdx = pageIndex - this.totalStoryPages;
    const start = albumIdx * PHOTOS_PER_ALBUM_PAGE;
    const slice = ALBUM_PHOTOS.slice(start, start + PHOTOS_PER_ALBUM_PAGE);
    const tex = renderAlbumPageWithPhotosTexture(
      albumIdx,
      this.totalAlbumPages,
      slice,
      this.albumImageMap
    );
    this.bakedAlbumTextureCache.set(pageIndex, tex);
    return tex;
  }

  private getPageTexture(pageIndex: number): THREE.CanvasTexture {
    const cached = this.pageTextureCache.get(pageIndex);
    if (cached) return cached;

    let tex: THREE.CanvasTexture;
    if (pageIndex < this.totalStoryPages) {
      const pageData = STORY_PAGES[pageIndex];
      const img = this.illustrationMap.get(pageData.id) ?? null;
      tex = renderStoryPageTexture(pageData, img);
    } else if (pageIndex < this.totalStoryPages + this.totalAlbumPages) {
      const albumIdx = pageIndex - this.totalStoryPages;
      tex = renderAlbumPageBaseTexture(albumIdx, this.totalAlbumPages);
    } else {
      tex = renderDedicationPageTexture();
    }

    this.pageTextureCache.set(pageIndex, tex);
    return tex;
  }

  private updateBlockHeights(): void {
    const ratio = this.totalPages > 1 ? this.currentPageIndex / (this.totalPages - 1) : 0;
    const minThick = 0.035;
    const rightThick = THREE.MathUtils.lerp(this.totalPageThickness, minThick, ratio * 0.85);
    const leftThick = THREE.MathUtils.lerp(minThick, this.totalPageThickness, ratio * 0.85);

    this.rightTopY = this.coverThickness + rightThick + 0.004;
    this.leftTopY = this.coverThickness + leftThick + 0.004;

    this.rightBlockMesh.scale.set(1, rightThick, 1);
    this.rightBlockMesh.position.set(
      this.pageWidth / 2,
      this.coverThickness + rightThick / 2,
      0
    );
    this.rightPageMesh.position.set(0, this.coverThickness + rightThick + 0.001, 0);
    this.rightPageMesh.visible = this.openProgress > 0.08;
    this.albumOverlay.root.position.set(0, this.coverThickness + rightThick + 0.002, 0);

    const showLeft = this.openProgress > 0.35 && this.currentPageIndex > 0;
    this.leftBlockMesh.visible = showLeft;
    this.leftPageMesh.visible = showLeft;

    this.leftBlockMesh.scale.set(1, leftThick, 1);
    this.leftBlockMesh.position.set(
      -this.pageWidth / 2,
      this.coverThickness + leftThick / 2,
      0
    );
    this.leftPageMesh.position.set(0, this.coverThickness + leftThick + 0.001, 0);

    // Update stepped fan of stacked sheets on left and right
    const leftFanCount = showLeft ? Math.min(7, this.currentPageIndex) : 0;
    const rightFanCount =
      this.openProgress > 0.08
        ? Math.min(7, this.totalPages - 1 - this.currentPageIndex)
        : 0;

    for (let s = 0; s < 7; s++) {
      const lSheet = this.leftFanSheets[s];
      lSheet.visible = s < leftFanCount;
      if (lSheet.visible) {
        const depthIdx = s + 1;
        lSheet.position.set(
          -depthIdx * 0.007,
          this.coverThickness + leftThick - depthIdx * 0.011,
          0
        );
      }

      const rSheet = this.rightFanSheets[s];
      rSheet.visible = s < rightFanCount;
      if (rSheet.visible) {
        const depthIdx = s + 1;
        rSheet.position.set(
          depthIdx * 0.007,
          this.coverThickness + rightThick - depthIdx * 0.011,
          0
        );
      }
    }
  }

  private refreshStaticPages(): void {
    // Clear cached textures when illustrations finish loading
    for (const tex of this.pageTextureCache.values()) {
      tex.dispose();
    }
    this.pageTextureCache.clear();

    const rightMat = this.rightPageMesh.material as THREE.MeshStandardMaterial;
    rightMat.map = this.getPageTexture(this.currentPageIndex);
    rightMat.needsUpdate = true;

    const leftMat = this.leftPageMesh.material as THREE.MeshStandardMaterial;
    leftMat.map = this.backPageTexture;
    leftMat.needsUpdate = true;

    this.syncAlbumForCurrentPage();
  }

  private syncAlbumForCurrentPage(): void {
    if (this.isOpen && this.isAlbumPageIndex(this.currentPageIndex)) {
      const albumIdx = this.currentPageIndex - this.totalStoryPages;
      const start = albumIdx * PHOTOS_PER_ALBUM_PAGE;
      const slice = ALBUM_PHOTOS.slice(start, start + PHOTOS_PER_ALBUM_PAGE);
      const alreadyVisited = this.visitedAlbumPages.has(this.currentPageIndex);
      this.visitedAlbumPages.add(this.currentPageIndex);
      void this.albumOverlay.showPhotos(slice, this.albumImageMap, alreadyVisited);
    } else {
      this.albumOverlay.clear();
    }
  }

  public openBook(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.targetOpenProgress = 1;
    this.sound.playBookOpen();
    this.sound.startMusic();
    this.callbacks.onOpenStateChanged?.(true);
    this.notifyPageState();
  }

  public closeBook(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.targetOpenProgress = 0;
    this.isTurning = false;
    this.turningGroup.visible = false;
    this.albumOverlay.clear();
    this.sound.playBookOpen();
    this.callbacks.onOpenStateChanged?.(false);
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  public getCurrentPageIndex(): number {
    return this.currentPageIndex;
  }

  public replayAlbum(): void {
    if (this.isAlbumPageIndex(this.currentPageIndex)) {
      this.visitedAlbumPages.delete(this.currentPageIndex);
      this.albumOverlay.replay();
    }
  }

  public turnNext(): void {
    if (!this.isOpen || this.isTurning) return;
    if (this.currentPageIndex >= this.totalPages - 1) return;
    this.startPageTurn(this.currentPageIndex + 1, 1);
  }

  public turnPrev(): void {
    if (!this.isOpen || this.isTurning) return;
    if (this.currentPageIndex <= 0) {
      this.closeBook();
      return;
    }
    this.startPageTurn(this.currentPageIndex - 1, -1);
  }

  private startPageTurn(targetIndex: number, dir: 1 | -1): void {
    this.isTurning = true;
    this.turnDirection = dir;
    this.pendingTargetPage = targetIndex;
    this.turnProgress = dir === 1 ? 0 : 1;

    this.sound.playPageTurn();

    const rightMat = this.rightPageMesh.material as THREE.MeshStandardMaterial;

    const getDisplayTex = (idx: number) => {
      if (this.isAlbumPageIndex(idx) && this.visitedAlbumPages.has(idx)) {
        return this.getBakedAlbumPageTexture(idx);
      }
      return this.getPageTexture(idx);
    };

    if (dir === 1) {
      // Turning forward: keep glued Polaroids on the turning sheet if leaving an album page
      this.turningFrontMat.map = this.isAlbumPageIndex(this.currentPageIndex)
        ? this.getBakedAlbumPageTexture(this.currentPageIndex)
        : this.getPageTexture(this.currentPageIndex);
      this.turningBackMat.map = this.backPageTexture;
      rightMat.map = getDisplayTex(targetIndex);
    } else {
      // Turning backward: turning sheet brings target page from left; right page keeps current baked look
      this.turningFrontMat.map = getDisplayTex(targetIndex);
      this.turningBackMat.map = this.backPageTexture;
      rightMat.map = this.isAlbumPageIndex(this.currentPageIndex)
        ? this.getBakedAlbumPageTexture(this.currentPageIndex)
        : this.getPageTexture(this.currentPageIndex);
    }

    this.albumOverlay.clear();

    this.turningFrontMat.needsUpdate = true;
    this.turningBackMat.needsUpdate = true;
    rightMat.needsUpdate = true;

    this.turningGroup.visible = true;
    this.deformTurningSheet(this.turnProgress);
  }

  private notifyPageState(): void {
    let pageKind: PageKind = 'story';
    if (this.currentPageIndex >= this.totalStoryPages + this.totalAlbumPages) {
      pageKind = 'dedication';
    } else if (this.currentPageIndex >= this.totalStoryPages) {
      pageKind = 'album';
    }
    this.callbacks.onPageChanged?.(this.currentPageIndex, this.totalPages, pageKind);
  }

  public getClosedCoverHitMesh(): THREE.Mesh {
    return this.closedHitMesh;
  }

  public getAlbumPhotoMeshes(): THREE.Mesh[] {
    return this.albumOverlay.getInteractableMeshes();
  }

  public update(dt: number): void {
    // Smoothly open/close front cover
    if (Math.abs(this.openProgress - this.targetOpenProgress) > 0.0005) {
      const speed = 1.6;
      if (this.openProgress < this.targetOpenProgress) {
        this.openProgress = Math.min(1, this.openProgress + dt * speed);
      } else {
        this.openProgress = Math.max(0, this.openProgress - dt * speed);
      }

      const ease = 1 - Math.pow(1 - this.openProgress, 3);
      // Swing front cover from 0 to -174 deg
      this.frontCoverPivot.rotation.z = ease * THREE.MathUtils.degToRad(174);
      // Lower pivot slightly when open so open cover rests naturally on table
      this.frontCoverPivot.position.y = THREE.MathUtils.lerp(
        this.coverThickness + this.totalPageThickness,
        this.coverThickness,
        ease
      );

      // Recess closed spine pipe as cover opens so it never protrudes between pages
      this.closedSpineGroup.visible = this.openProgress < 0.45;
      this.closedSpineGroup.scale.y = Math.max(0.15, 1 - ease * 0.85);
      this.innerCreaseMesh.visible = this.openProgress > 0.2;

      this.updateBlockHeights();

      if (this.openProgress === 1 && this.isOpen) {
        this.syncAlbumForCurrentPage();
      }
    }

    // Animate curved turning page
    if (this.isTurning) {
      const turnSpeed = 1.15;
      this.turnProgress += this.turnDirection * dt * turnSpeed;

      const done =
        (this.turnDirection === 1 && this.turnProgress >= 1) ||
        (this.turnDirection === -1 && this.turnProgress <= 0);

      if (done) {
        this.isTurning = false;
        this.turningGroup.visible = false;
        this.currentPageIndex = this.pendingTargetPage;

        const rightMat = this.rightPageMesh.material as THREE.MeshStandardMaterial;
        rightMat.map = this.getPageTexture(this.currentPageIndex);
        rightMat.needsUpdate = true;

        this.updateBlockHeights();
        this.syncAlbumForCurrentPage();
        this.notifyPageState();
      } else {
        const clamped = THREE.MathUtils.clamp(this.turnProgress, 0, 1);
        // Smooth ease-in-out on curve
        const easedT =
          clamped < 0.5
            ? 2 * clamped * clamped
            : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
        this.deformTurningSheet(easedT);
      }
    }

    this.albumOverlay.update(dt);
  }
}
