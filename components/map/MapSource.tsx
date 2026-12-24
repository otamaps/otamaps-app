import { ShapeSource as LibraryShapeSource } from "@rnmapbox/maps";

/**
 * The map library's `ShapeSource`, which turns its shape into text only when
 * it is given another one. The library's own does it each time it is rendered,
 * and the map screen has some twenty: every time a button or a pin changed, the
 * whole school was written out again, an eighth of a second on a slow phone.
 *
 * So a shape must be a new object when it changes, as those from `useMemo` are.
 */
export class ShapeSource extends LibraryShapeSource {
  private writtenShape: LibraryShapeSource["props"]["shape"];
  private written: string | undefined;

  _getShape() {
    const { shape } = this.props;
    if (shape !== this.writtenShape) {
      this.writtenShape = shape;
      this.written = super._getShape();
    }
    return this.written;
  }
}
