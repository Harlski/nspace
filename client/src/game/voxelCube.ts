/** A cube seen from the front: lit from the top left, for pictures built of blocks. */
export function paintCube(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string): void {
  const edge = size / 5;
  const rest = size - edge;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
  ctx.fillRect(x, y, size, edge);
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.fillRect(x, y + edge, edge, rest);
  ctx.fillStyle = "rgba(40, 0, 0, 0.34)";
  ctx.fillRect(x + rest, y + edge, edge, rest);
  ctx.fillStyle = "rgba(40, 0, 0, 0.24)";
  ctx.fillRect(x, y + rest, rest, edge);
}
