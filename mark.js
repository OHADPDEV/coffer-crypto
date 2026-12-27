let n7 = 0;
function mark7(kind) {
  const i = 'z' + (++n7), lg = (id, a, b, d) => `<linearGradient id="${id}${i}" ${d || 'x1="0" y1="0" x2="1" y2="1"'}><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  let defs, g, z, c;
  if (kind === 'crypto') {
    defs = lg('a', '#FFFFFF', '#C9D8F5') + lg('b', '#8FA9DC', '#4A64A4') + lg('c', '#F3F7FF', '#A9BFEA') + lg('d', '#B4C7EE', '#5F7ABB');
    g = [['256,142 256,214 194,276 150,276', 'a'], ['256,142 362,276 318,276 256,214', 'b'], ['256,238 256,310 218,348 146,348', 'c'], ['256,238 366,348 294,348 256,310', 'd']].map(f => `<polygon points="${f[0]}" fill="url(#${f[1]}${i})" stroke="#fff" stroke-opacity=".75" stroke-width="1.4" stroke-linejoin="round"/>`).join('');
    z = 1.5; c = [256, 245];
  } else {
    defs = lg('a', '#23A06C', '#0C5C3C') + lg('b', '#0B5638', '#04301F') + lg('c', '#D83F55', '#9C1B32') + lg('d', '#93162C', '#520817') +
      `<linearGradient id="g${i}" gradientUnits="userSpaceOnUse" x1="150" y1="120" x2="360" y2="390"><stop offset="0" stop-color="#FFFBE2"/><stop offset=".3" stop-color="#F3D588"/><stop offset=".5" stop-color="#C4933A"/><stop offset=".56" stop-color="#FFF1BD"/><stop offset="1" stop-color="#C9983F"/></linearGradient>`;
    const P = (a, x) => `<polygon points="${a}" ${x}/>`;
    g = ['238,120 238,322 124,284', '274,190 388,228 274,392'].map(a => P(a, `fill="none" stroke="url(#g${i})" stroke-width="19" stroke-linejoin="round"`)).join('') +
      P('238,120 238,244 124,284', `fill="url(#a${i})"`) + P('124,284 238,244 238,322', `fill="url(#b${i})"`) + P('274,190 388,228 274,268', `fill="url(#c${i})"`) + P('274,268 388,228 274,392', `fill="url(#d${i})"`) +
      `<path d="M124 284L238 244M274 268L388 228" stroke="url(#g${i})" stroke-width="6"/>`;
    z = 1.24; c = [256, 256];
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${defs}</defs><rect width="512" height="512" rx="116" fill="#000"/><g transform="translate(256 256) scale(${z}) translate(${-c[0]} ${-c[1]})">${g}</g></svg>`;
}
