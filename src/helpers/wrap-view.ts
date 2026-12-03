// How a photo of a round product shows the print that goes around it: the same shape the server draws the mock-up with
// (MockupCurve and MockupRim), good enough to see a design on the mug while it is dragged.

// This close to the outline a degree is less than a pixel wide.
const OUTLINE_DEGREES = 3;
const FARTHEST_CAMERA = 200;
// How many radii away the camera of a product photo is, about, while the outline on it was not measured.
const USUAL_DISTANCE = 7;

/** What a photo shows of the print, in the photo's pixels. */
export type WrapView = {
  center: number;
  top: number;
  height: number;
  /** Half the width of the part of the print that faces the camera, and the radians from its middle to its side. */
  half: number;
  angle: number;
  topBow: number;
  bottomBow: number;
  /** The part of the print that is, as shares of the print. */
  part: { x: number; y: number; width: number; height: number };
  /** How far the product's outline is from its middle at the top and the bottom of that part; null when not measured. */
  rim: { top: number; bottom: number } | null;
};

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** What a template's photo shows of its print; null for one that is not of a round product measured on Printify. */
export const parseWrapView = (printAreaConfig: string): WrapView | null => {
  try {
    const { curve, printifyBox: part, rim } = JSON.parse(printAreaConfig) as Record<string, Record<string, unknown> | undefined>;
    if (!curve || !part || ![curve.x, curve.y, curve.width, curve.height, curve.angle, curve.topBow, curve.bottomBow].every(isNumber)) return null;
    if (![part.x, part.y, part.width, part.height].every(isNumber)) return null;
    const { x, y, width, height, angle, topBow, bottomBow } = curve as Record<string, number>;
    if (width <= 0 || height <= 0 || angle <= 0 || angle >= 180 || (part.width as number) <= 0 || (part.height as number) <= 0) return null;
    return {
      center: x + width / 2,
      top: y,
      height,
      half: width / 2,
      angle: ((angle / 2) * Math.PI) / 180,
      topBow,
      bottomBow,
      part: part as WrapView["part"],
      rim: rim && isNumber(rim.top) && isNumber(rim.bottom) ? { top: rim.top, bottom: rim.bottom } : null,
    };
  } catch {
    return null;
  }
};

// How many radii away the camera is for the outline to be this many times as far from the middle as the part's side.
const cameraDistance = (outlineShare: number, angle: number) => {
  let near = 1 / Math.cos(angle);
  let far = FARTHEST_CAMERA;
  for (let step = 0; step < 60; step++) {
    const tried = (near + far) / 2;
    if ((tried - Math.cos(angle)) / (Math.sin(angle) * Math.sqrt(tried * tried - 1)) > outlineShare) far = tried;
    else near = tried;
  }
  return near;
};

/** A column of the photo: where it is on the print, as a share of its width, and where the print's top and bottom are in it. */
export type WrapColumn = { share: number; top: number; bottom: number };

/** Tells, for a column of the photo, what of the print is seen in it; null where none is. */
export const wrapColumns = (view: WrapView): ((x: number) => WrapColumn | null) => {
  const { center, half, angle, part } = view;
  const radius = half / Math.sin(angle);
  const middle = view.rim ? (view.rim.top + view.rim.bottom) / 2 : half;
  const distance = middle > half * 1.03 ? cameraDistance(middle / half, angle) : USUAL_DISTANCE;
  // A part that reaches the outline itself has nothing beside it.
  const rimmed = Math.acos(1 / distance) - (OUTLINE_DEGREES * Math.PI) / 180 > angle;
  const scale = rimmed ? (half * (distance - Math.cos(angle))) / Math.sin(angle) : 0;
  const end = rimmed ? Math.acos(1 / distance) - (OUTLINE_DEGREES * Math.PI) / 180 : 0;
  const outer = rimmed ? (scale * Math.sin(end)) / (distance - Math.cos(end)) : half;
  const rimAngle = (offset: number) => {
    const slope = offset / scale;
    return Math.asin(Math.min(1, (slope * distance) / Math.sqrt(1 + slope * slope))) - Math.atan(slope);
  };
  const edge = Math.cos(angle);
  // The whole print on the photo, of which the part may be a band.
  const printTop = view.top - (part.y / part.height) * view.height;
  const printHeight = view.height / part.height;

  return (x) => {
    const offset = Math.abs(x - center);
    if (offset > (rimmed ? outer : half)) return null;
    const turned = offset <= half ? Math.asin(offset / radius) : rimAngle(offset);
    const around = x < center ? -turned : turned;
    const share = part.x + part.width * ((around + angle) / (2 * angle));
    if (share < 0 || share > 1) return null;
    const bow = (Math.cos(turned) - edge) / (1 - edge) - 0.5;
    return { share, top: printTop + view.topBow * bow, bottom: printTop + printHeight + view.bottomBow * bow };
  };
};
