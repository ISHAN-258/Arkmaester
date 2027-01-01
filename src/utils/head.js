// Where the head points, in degrees, from many points of the face instead of three, so that one shaky point does not decide.
// Checked against a 3D head turned by known angles: right within about 5 degrees up to 30 to each side and 40 down.
const mid = (l) => { const s = [...l].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; };
const DEG = 180 / Math.PI;
const ACROSS = [[234, 454], [33, 263], [61, 291], [127, 356]];   // cheeks, outer corners of the eyes, corners of the mouth, temples
const DOWN = [[10, 152], [151, 175], [9, 17]];                     // forehead to chin, twice, and brow to lower lip

/**
 * lm: the 478 points of Face Mesh. Only the differences to how the person sat at the start are used later.
 * yaw: + = to the right side of the picture. pitch: + = down. size: distance of the eyes in picture widths, turned heads included.
 */
export function headAngles(lm, w, h) {
  const p = (i) => [lm[i].x * w, lm[i].y * h, (lm[i].z || 0) * w];
  const yaw = mid(ACROSS.map(([a, b]) => { const A = p(a), B = p(b); return Math.atan2(B[2] - A[2], B[0] - A[0]) * DEG; }));
  const pitch = mid(DOWN.map(([a, b]) => { const A = p(a), B = p(b); return Math.atan2(B[2] - A[2], B[1] - A[1]) * DEG; }));
  const A = p(33), B = p(263);
  return { yaw, pitch, size: Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) / w };
}

/** The same from the body model alone (nose and ears), for the time without Face Mesh. Rougher. */
export const roughAngles = (pose) => ({ yaw: pose.yaw * 32, pitch: pose.nod === null ? null : pose.nod * 39 });
export { mid };
