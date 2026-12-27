import * as THREE from "three";

/**
 * Tells whether an object could change any pixel of the next frame. Asks the same questions
 * as `WebGLRenderer` does before it draws, so "not seen" means the renderer skips it too:
 * bounds follow the geometry, however tall, and nothing on screen can be missed.
 */
export class ViewCull {
  private readonly frustum = new THREE.Frustum();
  private readonly mat = new THREE.Matrix4();
  private readonly drawnMat = new THREE.Matrix4();

  /** Call once a frame, after the camera moved. */
  setCamera(camera: THREE.Camera): void {
    camera.updateMatrixWorld();
    this.mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.mat);
  }

  /** Call after a draw. */
  noteDrawn(): void {
    this.drawnMat.copy(this.mat);
  }

  /** True when the view is no longer the one last drawn (beyond rounding). */
  movedSinceDraw(): boolean {
    const drawn = this.drawnMat.elements;
    return this.mat.elements.some((v, i) => Math.abs(v - drawn[i]!) > 1e-7);
  }

  /** True when any visible part of `root` is in view. */
  sees(root: THREE.Object3D): boolean {
    root.updateWorldMatrix(true, true);
    return this.seesPart(root);
  }

  private seesPart(obj: THREE.Object3D): boolean {
    if (!obj.visible) return false;
    if (obj instanceof THREE.Sprite) {
      if (!obj.frustumCulled || this.frustum.intersectsSprite(obj)) return true;
    } else if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Line ||
      obj instanceof THREE.Points
    ) {
      if (!obj.frustumCulled || this.frustum.intersectsObject(obj)) return true;
    }
    return obj.children.some((child) => this.seesPart(child));
  }
}
