// pixelRatio caps render resolution. shadowFilter: 0 low, 1 medium, 2 high.
export const QUALITY = {
  performance: { fogSteps: 0, fogScale: 0.5, density: 0.15, pixelRatio: 0.8, shadowSize: 512, shadowFilter: 0, bloom: false, bloomScale: 0.25, glow: 0.25, samples: 1, ssao: 0, clearCoat: false, anisotropy: 2 },
  low: { fogSteps: 0, fogScale: 0.5, density: 0.2, pixelRatio: 1, shadowSize: 512, shadowFilter: 0, bloom: false, bloomScale: 0.25, glow: 0.25, samples: 1, ssao: 0, clearCoat: false, anisotropy: 2 },
  medium: { fogSteps: 10, fogScale: 0.4, density: 0.5, pixelRatio: 1, shadowSize: 1024, shadowFilter: 1, bloom: true, bloomScale: 0.25, glow: 0.25, samples: 1, ssao: 0, clearCoat: true, anisotropy: 4 },
  high: { fogSteps: 16, fogScale: 0.5, density: 0.75, pixelRatio: 1.25, shadowSize: 1024, shadowFilter: 1, bloom: true, bloomScale: 0.5, glow: 0.5, samples: 1, ssao: 8, clearCoat: true, anisotropy: 8 },
  ultra: { fogSteps: 22, fogScale: 1, density: 1, pixelRatio: 2, shadowSize: 2048, shadowFilter: 2, bloom: true, bloomScale: 0.5, glow: 0.5, samples: 4, ssao: 16, clearCoat: true, anisotropy: 16 },
};

export function defaultQuality() {
  return matchMedia('(pointer: coarse)').matches ? 'low' : 'medium';
}
