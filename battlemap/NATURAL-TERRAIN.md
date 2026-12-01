# Natural raised terrain

In Build mode, place a terrain block, then right-click it and select **Natural raised terrain**. Use the block resize handles to set its width, depth, and height.

- **Footprint** keeps the current shape or changes it to a rectangle, ellipse, or convex polygon. For a custom polygon, enter 3–16 clockwise coordinate pairs between 0 and 1. The values are relative to the block’s width and depth. The ellipse uses 16 segments.
- **Side material** applies earth, exposed roots, moss, natural rock, fungal tissue, or masonry to the sides. **Existing finish** restores the block’s original finish.
- **Custom color**, **Texture scale**, and **Variation** tune the side finish. The variation is deterministic for a given block position.

Open [natural-raised-terrain.json](examples/natural-raised-terrain.json) through Studio’s scene JSON import to see two irregular shelves, a moss-covered block, and a block with its existing architectural finish. The example uses native terrain and contains no artwork.

## Scene JSON

Existing `volume` geometry fields define the footprint and elevation. Material settings are optional and apply only to eligible volumes.

```json
{
  "terrainNatural": {
    "material": "roots",
    "color": "#594532",
    "textureScale": 1.25,
    "variation": 30
  }
}
```

Omit `color` to use the material palette. `textureScale` ranges from 0.5 to 3 and defaults to 1. `variation` ranges from 0 to 100 and defaults to 15. Scenes without `terrainNatural` retain the existing finish.
