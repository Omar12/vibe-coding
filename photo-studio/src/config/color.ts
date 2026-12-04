/** Hue (deg) + saturation (0-1) at full value -> linear-ish display RGB 0..1 (HSV). */
export function hsvToRgb(h: number, s: number, v = 1): [number, number, number] {
  const hh = (((h % 360) + 360) % 360) / 60;
  const i = Math.floor(hh);
  const f = hh - i;
  const p = v * (1 - s);
  const q = v * (1 - s * f);
  const t = v * (1 - s * (1 - f));
  switch (i) {
    case 0:
      return [v, t, p];
    case 1:
      return [q, v, p];
    case 2:
      return [p, v, t];
    case 3:
      return [p, q, v];
    case 4:
      return [t, p, v];
    default:
      return [v, p, q];
  }
}

export function rgbToHex([r, g, b]: [number, number, number]): string {
  const h = (x: number) =>
    Math.round(Math.max(0, Math.min(1, x)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

export function lightColorHex(hue: number, saturation: number): string {
  return rgbToHex(hsvToRgb(hue, saturation));
}

/**
 * Approximate hue/saturation for a blackbody colour temperature, so light
 * presets can be expressed in Kelvin. Fit of Tanner Helland's approximation.
 */
export function kelvinToHueSat(kelvin: number): { hue: number; saturation: number } {
  const t = kelvin / 100;
  let r: number;
  let g: number;
  let b: number;
  if (t <= 66) {
    r = 255;
    g = 99.47 * Math.log(t) - 161.12;
    b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  } else {
    r = 329.7 * Math.pow(t - 60, -0.1332);
    g = 288.12 * Math.pow(t - 60, -0.0755);
    b = 255;
  }
  const c = (x: number) => Math.max(0, Math.min(255, x)) / 255;
  const [R, G, B] = [c(r), c(g), c(b)];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === R) h = 60 * (((G - B) / d) % 6);
    else if (max === G) h = 60 * ((B - R) / d + 2);
    else h = 60 * ((R - G) / d + 4);
  }
  return { hue: Math.round((h + 360) % 360), saturation: Math.round((max === 0 ? 0 : d / max) * 100) / 100 };
}
