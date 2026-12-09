import { describe, expect, it } from "vitest";
import {
  heightToY,
  mapToWorld,
  SEA_FLOOR,
  TERRAIN_SIZE,
  worldToMap,
  yToHeight,
} from "./space";

describe("space", () => {
  it("centres the map on the origin", () => {
    expect(mapToWorld(0.5, 0.5)).toEqual([0, 0]);
    expect(mapToWorld(0, 1)).toEqual([-TERRAIN_SIZE / 2, TERRAIN_SIZE / 2]);
    const [x, z] = worldToMap(...mapToWorld(0.12, 0.87));
    expect(x).toBeCloseTo(0.12);
    expect(z).toBeCloseTo(0.87);
  });

  it("puts the sea floor at y = 0 and scales with exaggeration", () => {
    expect(heightToY(SEA_FLOOR, 1)).toBe(0);
    expect(heightToY(0.5, 2)).toBeCloseTo(2 * heightToY(0.5, 1));
    expect(yToHeight(heightToY(0.37, 1.5), 1.5)).toBeCloseTo(0.37);
  });
});
