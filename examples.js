/* examples.js: built-in designs, in the same JSON format the app asks Claude for.
   Stroke indexes refer to the stroke-order data in data/ (cn = Make Me a Hanzi, jp = KanjiVG). */
window.SHODO_EXAMPLES = [
  {
    ch: '舞', script: 'cn', paper: 'rice',
    design: {
      meaning: 'dance',
      idea: 'The opening sweep becomes a ballerina in arabesque whose extended leg traces the stroke, and the long last vertical ends in a pointe shoe.',
      strokes: [
        { i: 0, do: 'hide' },
        { i: 13, do: 'reshape', pts: [[601, 472], [614, 479], [632, 500], [627, 700], [624, 862]] }
      ],
      art: [
        { t: 'brush', pts: [[396, 94], [401, 120], [397, 148]], w: 15, end: 'round' },
        { t: 'dot', x: 404, y: 72, r: 14 },
        { t: 'dot', x: 415, y: 57, r: 7 },
        { t: 'brush', pts: [[396, 98], [376, 74], [372, 48], [390, 28], [410, 22]], w: 7, end: 'taper' },
        { t: 'brush', pts: [[405, 98], [430, 78], [440, 52], [428, 32], [413, 24]], w: 7, end: 'taper' },
        { t: 'shape', pts: [[350, 152], [376, 134], [412, 130], [440, 142], [418, 158], [380, 166]], ink: 0.9 },
        { t: 'brush', pts: [[392, 156], [360, 196], [330, 232], [298, 268]], w: 14, end: 'taper' },
        { t: 'brush', pts: [[402, 158], [404, 184], [400, 206]], w: 11, end: 'taper' },
        { t: 'shape', pts: [[612, 858], [638, 858], [642, 890], [634, 928], [622, 934], [612, 900]], ink: 0.95 },
        { t: 'line', pts: [[604, 832], [644, 852]], w: 3.5 },
        { t: 'line', pts: [[644, 826], [604, 846]], w: 3.5 },
        { t: 'wash', pts: [[560, 934], [690, 934], [690, 952], [560, 952]], ink: 0.14, blur: 8 }
      ],
      seal: '舞', sealAt: [880, 900],
      caption: 'Even the strokes stand on their toes.',
      paint_prompt: 'Ink-wash calligraphy of the Chinese character 舞 (dance) on white rice paper. The first left-falling stroke is a tiny ballerina in arabesque: her extended leg forms the stroke, her arms are raised overhead in a soft oval, she wears a small black tutu. The long final vertical stroke is a dancer\'s leg ending in a satin pointe shoe with crossed ribbons. Every other stroke is bold regular-script brushwork with dry-brush texture. Keep the character clearly legible and keep the sketch\'s layout. Minimal and elegant, lots of white space, a small red seal at the lower right.'
    }
  },
  {
    ch: '笑', script: 'cn', paper: 'rice',
    design: {
      meaning: 'laugh',
      idea: 'The two dots under the bamboo close into laughing eyes, the crossbar of 夭 bends into a wide grin, and red blush warms the cheeks.',
      strokes: [
        { i: 2, do: 'reshape', pts: [[344, 372], [376, 336], [410, 368]], w: 0.6, end: 'taper' },
        { i: 5, do: 'reshape', pts: [[600, 352], [634, 314], [668, 348]], w: 0.6, end: 'taper' },
        { i: 7, do: 'reshape', pts: [[262, 556], [330, 606], [420, 636], [520, 638], [620, 616], [700, 576], [758, 540]] }
      ],
      art: [
        { t: 'dot', x: 300, y: 440, r: 32, color: 'red', ink: 0.3, z: 'back' },
        { t: 'dot', x: 716, y: 420, r: 32, color: 'red', ink: 0.3, z: 'back' },
        { t: 'line', pts: [[322, 334], [300, 322]], w: 4 },
        { t: 'line', pts: [[320, 356], [296, 358]], w: 4 },
        { t: 'line', pts: [[692, 318], [714, 306]], w: 4 },
        { t: 'line', pts: [[694, 340], [718, 342]], w: 4 }
      ],
      seal: '笑', sealAt: [890, 150],
      caption: 'A grin you can read.',
      paint_prompt: 'Playful ink calligraphy of the Chinese character 笑 (laugh) on white rice paper. The bamboo radical on top forms two eyebrows, and the dots beneath it are closed, upturned laughing eyes with small laugh lines; the horizontal of 夭 curves into a wide grin; soft red blush on both cheeks. The rest is confident black brush calligraphy with dry-brush edges. Keep the character legible and the sketch\'s layout. A small red seal in the top-right corner.'
    }
  },
  {
    ch: '骂', script: 'cn', paper: 'grid',
    design: {
      meaning: 'scold',
      idea: 'Slanted brows turn the two 口 into glaring eyes, and the last stroke of 马 sags into a scowl that spits ink.',
      weight: 0.72,
      strokes: [
        { i: 8, do: 'reshape', pts: [[196, 776], [280, 726], [400, 704], [520, 716], [634, 768]] }
      ],
      art: [
        { t: 'brush', pts: [[236, 104], [330, 120], [426, 152]], w: 24, end: 'press' },
        { t: 'brush', pts: [[508, 128], [600, 96], [700, 80]], w: 24, end: 'press' },
        { t: 'dot', x: 392, y: 244, r: 15 },
        { t: 'dot', x: 600, y: 226, r: 15 },
        { t: 'dot', x: 160, y: 760, r: 9 },
        { t: 'dot', x: 138, y: 740, r: 6 },
        { t: 'dot', x: 150, y: 796, r: 5 },
        { t: 'dot', x: 120, y: 772, r: 4 }
      ],
      seal: '骂', sealAt: [890, 900],
      caption: 'Two glares and a scowl.',
      paint_prompt: 'Bold ink calligraphy of the Chinese character 骂 (to scold) on practice paper with a dashed grid. The two 口 at the top are furious eyes with black pupils under thick slanted eyebrows; the bottom stroke of 马 bends down into a scowling mouth spitting a few ink droplets. Thick black brush strokes with dry-brush texture, comic and expressive. Keep the character legible and the sketch\'s layout. Small red seal at the lower right.'
    }
  },
  {
    ch: '仙', script: 'cn', paper: 'rice',
    design: {
      meaning: 'immortal',
      idea: 'The upright of the person radical becomes an immortal in a long robe, a ribbon trailing beside the first sweep, riding a cloud while a crane flies over the mountain.',
      strokes: [{ i: 1, do: 'hide' }],
      art: [
        { t: 'motif', name: 'mist', x: 560, y: 700, s: 420 },
        { t: 'shape', pts: [[306, 420], [332, 422], [344, 500], [350, 600], [362, 700], [392, 790], [340, 812], [270, 812], [226, 800], [256, 760], [270, 660], [284, 540], [296, 460]], ink: 0.92 },
        { t: 'dot', x: 322, y: 398, r: 18 },
        { t: 'dot', x: 326, y: 372, r: 9 },
        { t: 'brush', pts: [[318, 446], [352, 480], [384, 494]], w: 15, end: 'taper' },
        { t: 'line', pts: [[300, 440], [246, 492], [214, 570], [182, 646], [140, 706]], w: 4, ink: 0.7 },
        { t: 'motif', name: 'cloud', x: 300, y: 850, s: 200 },
        { t: 'motif', name: 'cloud', x: 120, y: 640, s: 110, flip: true },
        { t: 'motif', name: 'crane', x: 800, y: 210, s: 220 }
      ],
      seal: '仙', sealAt: [900, 900],
      caption: 'Robes for wings, clouds for a road.',
      paint_prompt: 'Chinese ink-wash painting of the character 仙 (immortal) on white rice paper. The person radical becomes a celestial immortal in long flowing robes with silk ribbons, standing on swirling auspicious clouds; the 山 part stays bold brush calligraphy wrapped in soft grey mist; a red-crowned crane flies across the upper right. Fine gongbi lines for the figure and crane, wet ink washes for clouds. Keep the character legible and the sketch\'s layout. Small red seal at the lower right.'
    }
  },
  {
    ch: '山', script: 'cn', paper: 'rice',
    design: {
      meaning: 'mountain',
      idea: 'Each upright stroke rises into a misty peak, with a red sun behind the middle one and two birds crossing the sky.',
      strokes: [],
      art: [
        { t: 'motif', name: 'sun', x: 600, y: 250, s: 120 },
        { t: 'wash', pts: [[330, 650], [400, 420], [466, 190], [520, 400], [610, 650]], ink: 0.16, blur: 12 },
        { t: 'wash', pts: [[150, 700], [200, 560], [236, 470], [290, 600], [330, 700]], ink: 0.13, blur: 10 },
        { t: 'wash', pts: [[650, 740], [700, 560], [752, 400], [800, 560], [860, 740]], ink: 0.13, blur: 10 },
        { t: 'wash', pts: [[220, 576], [330, 556], [470, 566], [600, 548], [790, 572], [760, 606], [600, 596], [460, 612], [320, 600], [230, 612]], color: 'white', ink: 0.55, blur: 26, z: 'front' },
        { t: 'motif', name: 'mist', x: 640, y: 780, s: 340, z: 'front' },
        { t: 'motif', name: 'bird', x: 250, y: 250, s: 44 },
        { t: 'motif', name: 'bird', x: 318, y: 222, s: 32 }
      ],
      seal: '山', sealAt: [880, 900],
      caption: 'Three peaks, one breath.',
      paint_prompt: 'Minimal Chinese shan-shui ink painting of the character 山 (mountain) on white rice paper. The three upright strokes rise into misty peaks with pale ink-wash slopes; a band of white mist cuts across their bases; a small red sun sits behind the middle peak; two tiny birds in the sky. Bold calligraphic strokes with dry-brush texture, soft washes, lots of white space. Keep the character legible and the sketch\'s layout. Small red seal at the lower right.'
    }
  },
  {
    ch: '雨', script: 'cn', paper: 'rice',
    design: {
      meaning: 'rain',
      idea: 'The four dots fall as raindrops inside the window of 雨, clouds gather above, and the rain ripples on the ground below.',
      strokes: [],
      art: [
        { t: 'wash', pts: [[90, 170], [400, 110], [900, 120], [960, 200], [500, 190], [120, 230]], ink: 0.1, blur: 24 },
        { t: 'motif', name: 'cloud', x: 190, y: 140, s: 200 },
        { t: 'motif', name: 'cloud', x: 830, y: 120, s: 160, flip: true },
        { t: 'motif', name: 'rain', x: 240, y: 870, s: 150 },
        { t: 'motif', name: 'rain', x: 520, y: 860, s: 150 },
        { t: 'motif', name: 'rain', x: 800, y: 870, s: 140 },
        { t: 'motif', name: 'ripple', x: 380, y: 945, s: 150 },
        { t: 'motif', name: 'ripple', x: 690, y: 950, s: 110 }
      ],
      seal: '雨', sealAt: [905, 560],
      caption: 'Four drops through the window.',
      paint_prompt: 'Ink-wash calligraphy of the Chinese character 雨 (rain) on white rice paper: the four dots are glossy falling raindrops, swirling auspicious clouds gather above the top stroke, fine slanted rain falls below the character and ripples spread on a puddle. Black regular-script brushwork with dry-brush texture, pale grey washes. Keep the character legible and the sketch\'s layout. Small red seal on the right.'
    }
  },
  {
    ch: '桜', script: 'jp', paper: 'peach',
    design: {
      meaning: 'cherry blossom',
      idea: 'The three short strokes at the top become twigs that open into blossoms in the same places, the tree radical stays the trunk, and a flower opens at the tip of its branch.',
      strokes: [{ i: 4, do: 'hide' }, { i: 5, do: 'hide' }, { i: 6, do: 'hide' }],
      art: [
        { t: 'brush', pts: [[414, 248], [448, 310], [474, 378]], w: 18, end: 'taper' },
        { t: 'brush', pts: [[546, 221], [582, 287], [601, 343]], w: 18, end: 'taper' },
        { t: 'brush', pts: [[759, 206], [758, 239], [715, 315], [674, 379]], w: 20, end: 'taper' },
        { t: 'motif', name: 'blossom', x: 418, y: 238, s: 230 },
        { t: 'motif', name: 'blossom', x: 548, y: 208, s: 250 },
        { t: 'motif', name: 'blossom', x: 762, y: 194, s: 260 },
        { t: 'motif', name: 'blossom', x: 388, y: 344, s: 150 },
        { t: 'dot', x: 620, y: 880, r: 9, color: 'red', ink: 0.7 },
        { t: 'dot', x: 700, y: 932, r: 7, color: 'red', ink: 0.6 },
        { t: 'dot', x: 540, y: 940, r: 8, color: 'red', ink: 0.65 },
        { t: 'dot', x: 840, y: 870, r: 6, color: 'red', ink: 0.55 },
        { t: 'dot', x: 900, y: 940, r: 7, color: 'red', ink: 0.6 }
      ],
      seal: '桜', sealAt: [110, 900],
      caption: 'The radical blooms.',
      paint_prompt: 'Japanese sumi-e calligraphy of the kanji 桜 (cherry blossom) on soft pink washi. The three short strokes at the top are thin dark twigs opening into pale pink cherry blossoms with ink stamens; the tree radical is a dark textured trunk with one blossom at the tip of its branch; a few petals drift down. Bold brushwork with dry-brush texture, delicate colour only in the flowers. Keep the kanji legible and the sketch\'s layout. Small red seal at the lower left.'
    }
  }
];
