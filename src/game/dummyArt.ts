import Phaser from 'phaser';
import { artTex } from './artpacks';

/** Clave de la textura del atlas del muñeco (cuadros `dN`…`dNW`, registrados en `ensureDummy`). Módulo aparte para que `fighterView` no importe la carga. */
export const artTexKey = artTex('dummy');
export const dummyReady = (scene: Phaser.Scene): boolean => scene.textures.exists(artTexKey) && scene.textures.get(artTexKey).has('dN');
