// pixelRatio caps render resolution. shadowFilter: 0 low, 1 medium, 2 high.
export const QUALITY = {
  low:    { fogSteps: 0, density: 0.2, pixelRatio: 1,   shadowSize: 512,  shadowFilter: 0, bloom: false, samples: 1, ssao: false, clearCoat: false, anisotropy: 2 },
  medium: { fogSteps: 12, density: 0.5, pixelRatio: 1.5, shadowSize: 1024, shadowFilter: 1, bloom: true,  samples: 1, ssao: false, clearCoat: true,  anisotropy: 8 },
  high:   { fogSteps: 22, density: 1, pixelRatio: 2,   shadowSize: 2048, shadowFilter: 2, bloom: true,  samples: 4, ssao: true,  clearCoat: true,  anisotropy: 16 },
};

export function defaultQuality() {
  return matchMedia('(pointer: coarse)').matches ? 'medium' : 'high';
}
