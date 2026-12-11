export const ringRadius = (n) => 2.6 + Math.max(0, n - 5) * 0.25;

// The viewer always sits nearest the camera (angle 0).
export function seatAngle(index, myIndex, count) {
  return ((index - myIndex) / Math.max(count, 5)) * Math.PI * 2;
}

export const polar = (angle, r, y = 0) => [Math.sin(angle) * r, y, Math.cos(angle) * r];

export const chitSpot = (index, count) => polar((index / count) * Math.PI * 2 + 0.3, 0.85, 0.07);

// The thief runs round the outside of the circle and out through the gate at the back.
export function escapePath(angle, radius) {
  const r = radius + 1.1;
  const points = [polar(angle, radius), polar(angle, r)];
  const a = Math.atan2(Math.sin(angle), Math.cos(angle));
  const end = a >= 0 ? Math.PI : -Math.PI;
  const steps = Math.ceil(Math.abs(end - a) / 0.35);
  for (let i = 1; i <= steps; i++) points.push(polar(a + ((end - a) * i) / steps, r));
  points.push([0, 0, -(radius + 3.4)], [1.5, 0, -(radius + 14)]);
  return points;
}
