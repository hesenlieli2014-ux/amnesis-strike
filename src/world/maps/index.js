// Every playable map. The menu (index.html) and the game both read this list.
export const MAPS = [
  { id: 'outpost', name: 'Outpost', desc: 'Desert compound. Two bomb sites, long sightlines.',
    menu: ['#35506b', '#d9a066', '#ffe2a8', '#a8744a', '#70492f', '#3d2a20'], dust: '#ffd49a' },
  { id: 'village', name: 'Village', desc: 'Cottage lanes, a well in the square and a church tower.',
    menu: ['#4f86b8', '#cfe3d0', '#fff3c4', '#7f9e5c', '#55743c', '#32481f'], dust: '#fff6c9',
    sky: { sky: '#a9cbe0', fog: [30, 90], hemi: ['#eef4ff', '#5d6b3c', 1.7], sun: ['#fff1cf', 2.4] } },
  { id: 'trainwreck', name: 'Trainwreck', desc: 'A derailed train across a country road. Push through the wreck.',
    menu: ['#4a4f63', '#d08a5a', '#ffd0a0', '#7a6250', '#4f4038', '#2b2624'], dust: '#ffb27a',
    sky: { sky: '#c99f80', fog: [26, 85], hemi: ['#ffe4cc', '#4d4030', 1.6], sun: ['#ffc489', 2.5] } },
  { id: 'funfair', name: 'Funfair', desc: 'An abandoned night fair. Carousel, ferris wheel, bumper cars.',
    menu: ['#0c0a24', '#4a2a5e', '#f4e9ff', '#3a2550', '#27183a', '#140c22'], dust: '#ff9fd0',
    sky: { sky: '#1b1836', fog: [28, 95], hemi: ['#a9b4ff', '#3a2a44', 1.5], sun: ['#b9c8ff', 1.2] } },
  { id: 'dust2', name: 'Dust2', desc: 'The classic desert town. Long A, mid doors, B tunnels.',
    menu: ['#5b8fc4', '#e8c48a', '#fff0c2', '#c29a62', '#91693f', '#573c24'], dust: '#ffdca0',
    sky: { sky: '#b9d3e8', fog: [60, 190], hemi: ['#fff6e6', '#8a7350', 1.9], sun: ['#ffedc4', 2.3] },
    // Positions are in metres after the model is scaled and centred.
    model: { url: '/assets/maps/dust2.glb', scale: 1.875 },
    layout: { t: [-30, 8, 47.5], ct: [-7.5, 1.65, -30], sites: [['A', 32.5, 7.2, -35], ['B', -37.5, 4.8, -27.5]], span: 136, climb: 0.8 } },
  { id: 'italy', name: 'Italy', desc: 'The classic market town. Tight alleys and courtyards. Model by vrchris (CC BY 4.0).',
    menu: ['#5f8fc0', '#f0d3a2', '#fff1cc', '#c98f5e', '#8f5a3c', '#4a2f22'], dust: '#ffe0b0',
    sky: { sky: '#b7d2ea', fog: [55, 180], hemi: ['#fff5e4', '#80705a', 1.9], sun: ['#ffeac0', 2.2] },
    model: { url: '/assets/maps/italy.glb', scale: 0.025 },
    // Sites sit on the open ground in front of the market stall (A) and in the lower courtyard (B).
    layout: { t: [-17.5, 1.3, 45], ct: [17.5, 6, -53.75], sites: [['A', 13.75, 2, 13.75], ['B', -23.75, 2, -23.75]], span: 132, climb: 0.8 } },
];

export const findMap = (id) => MAPS.find((m) => m.id === id) ?? MAPS[0];
