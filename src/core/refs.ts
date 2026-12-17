import { FOG_FAR } from './config';
import * as THREE from 'three';

/**
 * 渲染容器的唯一出口。
 * 其他模块一律从这里拿 renderer / scene / camera，不再各自 new。
 */
export const canvas = document.getElementById('c') as HTMLCanvasElement;

export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

export const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd2e9fb, 180, FOG_FAR);

export const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.6, 2600);
camera.position.set(0, 8, 20);
