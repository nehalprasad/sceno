/** Floral: a doorstep petal rangoli in pastel. */
export const floral = {
  ground: '#F8E9EA', // blush
  groundDeep: '#F1D9DC',
  ink: '#3B1F2B', // plum, 13:1 on ground
  inkSoft: '#62404D', // 7:1 on ground
  gold: '#B98A3E',
  goldSoft: 'rgba(185,138,62,0.45)',
  card: 'rgba(255,250,250,0.72)',
  glow: 'rgba(255,233,196,0.95)',
  petals: ['#EBA9B7', '#C7B3E3', '#A9D3BF', '#F4D58A', '#F5BFA0'] as const,
};
/** Lighter tip for each petal colour, for the two-tone fill. */
export const petalTips = ['#F8D8DF', '#E6DCF3', '#D7EDE2', '#FBEBC4', '#FBDCCB'] as const;
