const ink = '#131638';
const svg = (body, box='0 0 300 200', cls='art') => `<svg class="${cls}" viewBox="${box}" aria-hidden="true">${body}</svg>`;
const eyes = `<ellipse cx="0" cy="0" rx="17" ry="11" fill="white"/><ellipse cx="43" cy="3" rx="17" ry="11" fill="white"/><circle cx="-7" cy="-1" r="9" fill="${ink}"/><circle cx="36" cy="2" r="9" fill="${ink}"/>`;
const smile = `<path d="M9 17q12-3 24 0 2 19-12 19T9 17" fill="${ink}"/><path d="M14 33q7-11 16-3-5 10-16 3" fill="#ff67ad"/>`;
const cloud = (x,y,scale=1,color='#fffdf9') => `<path transform="translate(${x} ${y}) scale(${scale})" d="M12 29C-5 29-4 10 13 11 14-2 36-5 43 9c16-4 24 20 7 20Z" fill="${color}"/>`;
const skyline = `<path fill="#b6a5fc" d="M0 200v-22l14-12 12 9v-22h24v18h18v-47l12-8 8 11v23h28v-16h23v18h22v-52h18v-22h8l4-24 4 24h8v22h9v63h14v-11h18v-22h21v25h10v-8h25v62Z"/>`;
const blob = (color='#fa72b7') => svg(`<path d="M10 200q-9-69 50-81 1-56 63-56 60-4 73 48 63-9 88 38l16 51Z" fill="${color}"/><g transform="translate(113 134)">${eyes}</g>`);
const starArt = svg(`<path d="M151 32q9-16 21 0l26 41 51 6q18 2 10 17l-35 38 9 52q1 13-16 9l-53-23-48 24q-17 4-15-15l6-46-36-36q-10-15 8-19l55-8Z" fill="#ffdd00"/><path d="m139 122q7-15 16 0m21-4q8-15 18 0" stroke="${ink}" stroke-width="5" stroke-linecap="round" fill="none"/><g transform="translate(143 111)">${smile}</g>`);
const landscape = (kind) => svg(`${skyline}${cloud(43,31,.7,'#478cff')}<path d="M0 138q30-32 58 0 18-29 64 3l178 4v55H0Z" fill="#94df53"/>${kind==='river'?'<path d="M18 146q145-120 263-8" fill="none" stroke="#9582ee" stroke-width="10"/><path d="M0 154h300v46H0Z" fill="#458cff"/><path d="m66 196 234-51m-211 49v-8m35 2v-9m40 1v-9m43-3v-9" stroke="#fff" stroke-width="6"/>':kind==='market'?'<path d="M40 109h179v91H40Z" fill="#a65055"/><path d="M31 118l32-47h132l35 47q-17 25-42 0-25 28-46 0-22 28-44 0-22 25-44 0Z" fill="#ff71b6"/><path d="M82 73h26l-6 51H57zm65 0h27l15 51h-43z" fill="#fff4e5"/>':'<path d="M43 138V95l18-6 7 44Z" fill="#ed746f"/><path d="M14 153l55-42 50 27v62H14Z" fill="#fff4e5"/><path d="M4 159l65-57 61 42-61-16Z" fill="#ff70ae"/><path d="M104 200v-68l72-48 62 47v69Z" fill="#fff4ec"/><path d="m91 140 81-63 85 64-78-32Z" fill="#ff75b4"/><path d="M140 146h18v23h-18zm43 0h18v23h-18z" fill="#8c7dcf"/>'}`);
const logo = svg(`<path fill="#ff69b4" d="M30 2C10 2 3 14 3 28q0 14 24 40 4 4 8 0 23-25 23-40C58 12 47 2 30 2Z"/><ellipse fill="#fff" cx="30" cy="27" rx="15" ry="14"/><circle cx="24" cy="27" r="3.6" fill="${ink}"/><circle cx="36" cy="27" r="3.6" fill="${ink}"/>`, '0 0 61 72','logo');
const avatar = svg(`<circle cx="50" cy="50" r="50" fill="#d1f744"/><path d="M0 56q50-30 100 0a50 50 0 0 1-100 0Z" fill="#52c783"/><g transform="translate(36 53) scale(.63)">${eyes}</g>`, '0 0 100 100','avatar');
const image = name => `<img class='art' src='assets/${name}.png' alt=''>`;
const heroBuddy = image('buddy');

export { svg, cloud, skyline, heroBuddy, blob, starArt, landscape, logo, avatar, image };
