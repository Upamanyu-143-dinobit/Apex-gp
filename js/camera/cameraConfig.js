// Offsets are in car space (x right, y up, z forward), in metres.
// A car model can override "eye" with a node named cam_<id> (cam_eye, cam_halo, cam_nose, cam_rear).
export const VIEWS = [
  { id: 'chase', label: 'Chase', type: 'chase', fov: 0.8, boost: 0.25, shake: 0.02 },
  { id: 'eye', label: 'Driver eye', type: 'mount', eye: [0, 0.88, 0.02], look: [0, 0.7, 10], fov: 1.0, boost: 0.12, shake: 0.008, hide: ['helmet'] },
  { id: 'halo', label: 'Halo', type: 'mount', eye: [0, 1.08, -0.2], look: [0, 0.6, 9], fov: 0.95, boost: 0.14, shake: 0.007 },
  { id: 'nose', label: 'Nose', type: 'mount', eye: [0, 0.64, 2.05], look: [0, 0.45, 12], fov: 0.95, boost: 0.18, shake: 0.009 },
  { id: 'rear', label: 'Rear wing', type: 'mount', eye: [0, 1.5, -2.9], look: [0, 0.7, 5], fov: 0.9, boost: 0.16, shake: 0.008 },
  { id: 'tv', label: 'TV', type: 'tv', fov: 0.7, boost: 0.05, shake: 0 },
  { id: 'orbit', label: 'Free orbit', type: 'orbit', fov: 0.8, boost: 0, shake: 0 },
];
export const TRANSITION_SECONDS = 0.6;
