// @ts-nocheck
import * as THREE from 'three';
import { scene } from '../core/refs';

/* 场景容器见 core/refs.ts */

/* ---------- 灯光 ---------- */
export const hemi = new THREE.HemisphereLight(0xcfe4f5, 0x4a5540, 1.05);
scene.add(hemi);

export const SUN_DIR = new THREE.Vector3(0.42, 0.62, -0.66).normalize();
export const sun = new THREE.DirectionalLight(0xfff2da, 2.0);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -78;
sun.shadow.camera.right = 78;
sun.shadow.camera.top = 78;
sun.shadow.camera.bottom = -78;
sun.shadow.camera.near = 20;
sun.shadow.camera.far = 320;
sun.shadow.bias = -0.0016;
sun.shadow.normalBias = 0.4;
scene.add(sun);
scene.add(sun.target);

