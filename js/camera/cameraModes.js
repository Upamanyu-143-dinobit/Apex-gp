// Each mode writes where the camera sits (eye) and what it looks at, in world space.
const place = (out, car, h, [x, y, z]) => {
  const sin = Math.sin(h), cos = Math.cos(h);
  out.set(car.x + x * cos + z * sin, car.y + y, car.z - x * sin + z * cos);
};
const follow = (from, to, rate, dt) =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * (1 - Math.exp(-rate * dt));

export const MODES = {
  mount(view, c, eye, target) {
    place(eye, c.position, c.heading, view.eye);
    place(target, c.position, c.heading, view.look);
    const slope = -Math.tan(c.tilt);
    eye.y += slope * view.eye[2];
    target.y += slope * view.look[2];
    target.y += c.pitch * view.look[2]; // nose dips under braking, lifts under power
  },
  chase(view, c, eye, target, dt) {
    c.chaseHeading = follow(c.chaseHeading, c.heading, 6, dt);
    const distance = c.settings.distance - c.ratio;
    target.set(c.position.x + c.motion.vx * 0.03, c.position.y + 0.8, c.position.z + c.motion.vz * 0.03);
    eye.set(target.x - Math.sin(c.chaseHeading) * distance, target.y + c.settings.height,
      target.z - Math.cos(c.chaseHeading) * distance);
  },
  tv(view, c, eye, target, dt) {
    c.tvHeading = follow(c.tvHeading, c.heading, 1.5, dt);
    place(eye, c.position, c.tvHeading, [6, 8, -11]);
    place(target, c.position, c.tvHeading, [0, 0.5, 3]);
  },
};
