// How each map is lit, graded and finished, on top of its own `env` (sky colours, sun, fog). Read by lookOf in main.js.
//   envLight: how strongly the sky lights the shade.  clouds: 0..1 cover.  air: dust | snow | sand | ember.
//   reflect: glossy floor, 0..1.  puddles: rain on the floor, 0..1.  grade: see Post.setMap (fx/post.js).
const LOOKS = {
  arena: { reflect: 0.6, clouds: 0.52, envLight: 1.05, grade: { light: '#8a857c', shadow: '#6f80a0', bloom: 0.5 } },
  crateyard: { reflect: 0.45, clouds: 0.5 },
  courtyard: { clouds: 0.48, grade: { exposure: 0.94, haze: 0.004, light: '#8e867a' } },
  warehouse: { reflect: 0.5, clouds: 0.45, grade: { haze: 0.009 } },
  harbor: { puddles: 1, clouds: 0.56, cloudScale: 1.1, envLight: 1.5, bounce: 0x6d5a62, grade: { exposure: 1.12, haze: 0.009, shadow: '#6e78a2', light: '#96846e', bloom: 0.6, contrast: 0.08 } },
  quarry: { air: 'sand', clouds: 0.4, grade: { haze: 0.006, light: '#90867a', shadow: '#7a7c8a' } },
  rooftops: { clouds: 0.56, grade: { light: '#928672', shadow: '#727ca0' } },
  snowbridge: { air: 'snow', clouds: 0.62, snow: true, grade: { exposure: 0.92, shadow: '#7284a4', haze: 0.005 } },
  crossroads: { clouds: 0.5, grade: { exposure: 0.86, bloom: 0.3 } },
  halls: { noSky: true, clouds: 0, envLight: 1, grade: { exposure: 1.2, sat: -0.12, haze: 0, bloom: 0.7, vig: 0.28 } },
};
const LAVA = { air: 'ember', clouds: 0.5, grade: { bloom: 0.7, haze: 0.006, light: '#8e847c' } };
export const lookFor = (map) => ({ envLight: 1, ...(map.env || {}), ...(map.liquid && map.liquid.kind === 'lava' ? LAVA : {}), ...(LOOKS[map.id] || {}) });
