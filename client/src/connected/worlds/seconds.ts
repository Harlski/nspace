import * as THREE from "three";

/** The seconds that are left, on the line that shows them, where it gets shorter. */
export class Seconds {
  readonly sprite: THREE.Sprite;
  private readonly canvas = document.createElement("canvas");
  private readonly map = new THREE.CanvasTexture(this.canvas);
  private said = "";

  constructor(parent: THREE.Object3D) {
    [this.canvas.width, this.canvas.height] = [112, 80];
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.map, transparent: true, depthTest: false, toneMapped: false, fog: false }));
    this.sprite.renderOrder = 5;
    parent.add(this.sprite);
  }
  show(n: number, soon: boolean, x: number, y: number, z: number, size: number): void {
    this.sprite.visible = true;
    this.sprite.position.set(x, y, z);
    this.sprite.scale.set(size * 1.4, size, 1);
    const said = `${n}${soon}`;
    const g = this.canvas.getContext("2d");
    if (said === this.said || !g) return;
    this.said = said;
    g.clearRect(0, 0, 112, 80);
    g.fillStyle = soon ? "#e0362c" : "#3a3346";
    g.beginPath();
    g.roundRect(2, 2, 108, 76, 24);
    g.fill();
    g.fillStyle = "#fff";
    g.font = "800 56px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(n), 56, 43);
    this.map.needsUpdate = true;
  }
}
