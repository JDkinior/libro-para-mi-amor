import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createDustSpriteTexture, createWoodTextures } from '../textures/materialTextures';

export class TableEnvironment {
  public readonly group = new THREE.Group();

  private candleLight!: THREE.PointLight;
  private flameMesh!: THREE.Mesh;
  private flameGlow!: THREE.Mesh;
  private dustPoints!: THREE.Points;
  private dustBasePositions!: Float32Array;
  private envRT: THREE.WebGLRenderTarget | null = null;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.setupLighting(scene, renderer);
    this.buildTable();
    this.buildCandle();
    this.buildRosePetals();
    this.buildDustMotes();
    scene.add(this.group);
  }

  private setupLighting(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = this.envRT.texture;
    scene.environmentIntensity = 0.34;
    roomEnv.dispose();
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xffe7c8, 0x26110d, 0.52);
    this.group.add(hemi);

    // Warm overhead reading lamp light
    const keyLight = new THREE.DirectionalLight(0xffe4be, 1.85);
    keyLight.position.set(1.6, 5.4, 2.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -3.8;
    keyLight.shadow.camera.right = 3.8;
    keyLight.shadow.camera.top = 3.8;
    keyLight.shadow.camera.bottom = -3.8;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.015;
    this.group.add(keyLight);

    // Subtle cool moonlight rim fill for cinematic contrast
    const rimLight = new THREE.DirectionalLight(0x9cb8e8, 0.36);
    rimLight.position.set(-4.0, 2.6, -3.2);
    this.group.add(rimLight);
  }

  private buildTable(): void {
    const wood = createWoodTextures();

    const tableGeo = new THREE.BoxGeometry(16, 0.32, 12);
    const tableMat = new THREE.MeshStandardMaterial({
      map: wood.map,
      bumpMap: wood.bumpMap,
      bumpScale: 0.018,
      roughnessMap: wood.roughnessMap,
      roughness: 0.62,
      metalness: 0.05,
    });

    const table = new THREE.Mesh(tableGeo, tableMat);
    table.position.set(0, -0.16, 0);
    table.receiveShadow = true;
    this.group.add(table);
  }

  private buildCandle(): void {
    const candleGroup = new THREE.Group();
    candleGroup.position.set(-0.62, 0, -1.62);

    // Vintage lathe-turned brass candlestick (compact height so flame stays in frame)
    const points = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.22, 0.035),
      new THREE.Vector2(0.10, 0.075),
      new THREE.Vector2(0.05, 0.17),
      new THREE.Vector2(0.078, 0.23),
      new THREE.Vector2(0.048, 0.31),
      new THREE.Vector2(0.14, 0.34),
      new THREE.Vector2(0.15, 0.37),
      new THREE.Vector2(0.095, 0.37),
      new THREE.Vector2(0.088, 0.34),
    ];
    const holderGeo = new THREE.LatheGeometry(points, 28);
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc99c4a,
      roughness: 0.28,
      metalness: 0.88,
    });
    const holder = new THREE.Mesh(holderGeo, brassMat);
    holder.castShadow = true;
    holder.receiveShadow = true;
    candleGroup.add(holder);

    // Beeswax pillar
    const waxGeo = new THREE.CylinderGeometry(0.082, 0.088, 0.34, 22);
    const waxMat = new THREE.MeshStandardMaterial({
      color: 0xf4e8ce,
      roughness: 0.68,
      metalness: 0.0,
      emissive: 0x3b1f08,
      emissiveIntensity: 0.28,
    });
    const wax = new THREE.Mesh(waxGeo, waxMat);
    wax.position.y = 0.52;
    wax.castShadow = true;
    candleGroup.add(wax);

    // Wick
    const wickGeo = new THREE.CylinderGeometry(0.006, 0.008, 0.04, 8);
    const wickMat = new THREE.MeshStandardMaterial({ color: 0x1e1410, roughness: 0.9 });
    const wick = new THREE.Mesh(wickGeo, wickMat);
    wick.position.y = 0.71;
    candleGroup.add(wick);

    // Flame teardrop
    const flameGeo = new THREE.SphereGeometry(0.028, 12, 12);
    flameGeo.scale(0.68, 1.85, 0.68);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd57c });
    this.flameMesh = new THREE.Mesh(flameGeo, flameMat);
    this.flameMesh.position.y = 0.77;
    candleGroup.add(this.flameMesh);

    const glowGeo = new THREE.SphereGeometry(0.075, 12, 12);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xff9a3c,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.flameGlow = new THREE.Mesh(glowGeo, glowMat);
    this.flameGlow.position.y = 0.77;
    candleGroup.add(this.flameGlow);

    // Flickering warm candle point light
    this.candleLight = new THREE.PointLight(0xffa94d, 2.8, 10, 1.6);
    this.candleLight.position.set(0, 0.84, 0);
    this.candleLight.castShadow = true;
    this.candleLight.shadow.mapSize.set(512, 512);
    this.candleLight.shadow.bias = -0.001;
    candleGroup.add(this.candleLight);

    this.group.add(candleGroup);
  }

  private buildRosePetals(): void {
    const petalGeo = new THREE.CircleGeometry(0.065, 10);
    petalGeo.scale(1.25, 0.8, 1);
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0x6f1525,
      roughness: 0.78,
      side: THREE.DoubleSide,
    });

    const spots: Array<[number, number, number]> = [
      [-1.55, -1.05, 0.4],
      [-1.4, -1.18, 1.2],
      [-1.72, -1.25, -0.8],
      [1.42, 0.95, 0.7],
      [1.56, 0.84, 2.1],
    ];

    for (const [x, z, rot] of spots) {
      const petal = new THREE.Mesh(petalGeo, petalMat);
      petal.rotation.x = -Math.PI / 2;
      petal.rotation.z = rot;
      petal.position.set(x, 0.008, z);
      petal.receiveShadow = true;
      this.group.add(petal);
    }
  }

  private buildDustMotes(): void {
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 5.2;
      positions[i * 3 + 1] = 0.25 + Math.random() * 2.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 4.4;
    }
    this.dustBasePositions = new Float32Array(positions);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      map: createDustSpriteTexture(),
      size: 0.045,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.dustPoints = new THREE.Points(geo, mat);
    this.group.add(this.dustPoints);
  }

  public update(timeSec: number): void {
    // Organic candle flicker
    const flicker =
      Math.sin(timeSec * 7.3) * 0.14 +
      Math.sin(timeSec * 13.7) * 0.09 +
      Math.sin(timeSec * 23.1) * 0.05;

    this.candleLight.intensity = 2.75 + flicker * 1.1;
    const scaleY = 1 + flicker * 0.16;
    const scaleXZ = 1 - flicker * 0.06;
    this.flameMesh.scale.set(scaleXZ, scaleY, scaleXZ);
    this.flameMesh.position.x = Math.sin(timeSec * 5.2) * 0.0035;
    this.flameGlow.scale.setScalar(1 + flicker * 0.22);

    // Gentle floating golden dust motes
    const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const idx = i / 3;
      arr[i] = this.dustBasePositions[i] + Math.sin(timeSec * 0.35 + idx) * 0.09;
      arr[i + 1] = this.dustBasePositions[i + 1] + Math.sin(timeSec * 0.45 + idx * 1.7) * 0.07;
      arr[i + 2] = this.dustBasePositions[i + 2] + Math.cos(timeSec * 0.3 + idx * 0.9) * 0.08;
    }
    posAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.envRT?.dispose();
  }
}
