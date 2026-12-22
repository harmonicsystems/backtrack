// The vowel on the drone (Setup ▸ Drone ▸ Vowel, and the Desk's Vowel pad; 2026-12-16, David: "Vowel on its own would be
// helpful for understanding and practice"). The source-filter model made audible: the drone (the Wash or the Synth) is
// the source, three formant resonances are the mouth, and a vowel is where those resonances sit. Moving F1 and F2 moves
// which of the drone's harmonics ring, as a singer's tongue and jaw do.
//
//   in ─┬─ dry ─────────────────────────────────────────────── out      (vowel off: dry 1, wet 0)
//       ├─ bandpass F1 ─ a1 ─┐
//       ├─ bandpass F2 ─ a2 ─┼─ wet (loudness matched) ───────── out
//       ├─ bandpass F3 ─ a3 ─┤
//       └─ body ─────────────┘
//
// A parallel formant bank (as Klatt's parallel synthesizer): each resonance's level is what a cascade of the three would
// give at its peak (formants close together lift each other, so /u/'s F2 is strong and /i/'s is weak), and the second
// resonance is inverted so that the skirts between neighbours add, as in a cascade, instead of cancelling. `body` keeps
// a little of the dry sound under it. The wet level is set so that a source falling 6 dB an octave (a reed, a bowed
// string: the Synth's default) comes out as loud as it went in, for every vowel: a louder vowel would sound "better".
// No DOM, no settings: makeVowel(c) builds it on any context (live in audio.js, offline in render.js), vowelSpec(g)
// reads S or a take-shaped copy.

// [id, short name, IPA, key word, F1, F2, F3] — Hillenbrand, Getty, Clark & Wheeler (1995), the averages for adult men
// (American English). The Voice setting moves them (VOICES below); they're a starting point: the pad moves F1 and F2 anywhere.
export const VOWELS = [
  ['ee', 'ee', 'i', 'beet', 342, 2322, 3000],
  ['ih', 'ih', 'ɪ', 'bit', 427, 2034, 2684],
  ['ay', 'ay', 'e', 'bait', 476, 2089, 2691],
  ['eh', 'eh', 'ɛ', 'bet', 580, 1799, 2605],
  ['ae', 'a', 'æ', 'bat', 588, 1952, 2601],
  ['ah', 'ah', 'ɑ', 'father', 768, 1333, 2522],
  ['uh', 'uh', 'ʌ', 'but', 623, 1200, 2550],
  ['aw', 'aw', 'ɔ', 'bought', 652, 997, 2538],
  ['oh', 'oh', 'o', 'boat', 497, 910, 2459],
  ['uu', 'oo', 'ʊ', 'book', 469, 1122, 2434],
  ['oo', 'oo', 'u', 'boot', 378, 997, 2343],
];
// Other languages' vowels (2026-12-19, David: "an overlay of different vowel shapes for different languages. Swedish and
// Spanish would be excellent"), drawn over the English chart on the Desk's Vowel pad and played like any named vowel.
// [id, short name, IPA, key word, men's F1 F2 F3, women's F1 F2 F3]. Their own measurements, not English's:
//  Swedish: the nine long vowels of Central (Stockholm) Swedish, SwehVd (Persson 2024, Phonetica 81; data at
//   github.com/hlplab/SwehVd-corpus): hVd words, the vowel's midpoint, the mean of each talker's mean (24 men, 24 women).
//   Swedish /iː/ sits further back than /eː/ (its F2 lower, F3 higher), as Stockholm speakers say it; /iː/ and /yː/
//   differ mostly in F3, which the pad doesn't move, so only the menu or a tap on the label gives /yː/ its own.
//  Spanish: Madrid (Iberian) Spanish, Chládková, Escudero & Boersma (2011, JASA 130), Table I (geometric means of F1 and
//   F2 over every context, men and women apart). They give no F3, so F3 is the nearest
//   English vowel's (Hillenbrand), which the ear hears least of the three.
// Six more (2026-12-19, David: "French, German, Dutch, and three other languages with distinct vowel characteristics"; the
//  three are Korean, Turkish and Japanese, each with vowels English lacks: ɯ, ʌ against o, front rounded y ø, ɯ unrounded):
//  French: Calliope (1989)'s reference values for read speech (men and women, to 50 Hz), as printed in Gendrot &
//   Adda-Decker (Interspeech 2005) Table 3; F3 from their Table 5 (broadcast news, 15 men, 15 women).
//  German: Pätzold & Simpson (1997), Kiel Corpus of Read Speech, Table 2 medians (11 men, 11 women); the long vowels and ɛ.
//  Dutch: Adank, van Hout & Smits (2004, JASA 116), Northern Standard Dutch, 20 talkers; Table I at the vowel's middle,
//   the long mid vowels eː øː oː (which glide) from Table II at a quarter of the way in, before the glide.
//  Korean: Yang (1996, J. Phonetics 24), Seoul, men and women (as packaged in phonTools' y96); y and ø are older speakers'.
//  Turkish: Malkoç (2009, Dil Dergisi 146), 10 men, 10 women, read words, midpoint.
//  Japanese: Yazawa & Kondo (ICPhS 2019), Tokyo, 8 men, 8 women, the long vowels at the midpoint; no F3, so the nearest
//   English vowel's, as for Spanish.
// Finnish (2026-12-21, David: "We need to add Finnish and Russian"): Kuronen (2000, Vokaluttalets akustik i sverigesvenska,
//  finlandssvenska och finska, University of Jyväskylä), Table 19: mean F1–F4 of the eight long vowels with sentence stress,
//  read sentences, four men aged 17–18 from Tampere (Tammerfors). Men only (his women's Finnish is plotted, not tabled), so
//  women's values are the men's scaled by Hillenbrand's women/men ratio, as for the British Isles accents. Kuronen notes
//  Tampere's own colour: ɑː and oː sit lower and further forward than in standard Finnish. Key words are ordinary words with
//  the vowel, not his test sentences.
// Three Chinese varieties (2026-12-21, David: "If we could add 3 Chinese dialects", "Only vowel shapes for now": no tones):
//  Mandarin: Meng, Chen & Li (2006, "Statistical survey of monophthong formants in Mandarin", PACLIC 20), mean F1 F2 F3 of
//   126 men and 212 women, broadcasting students of Standard Mandarin (Putonghua) from many provinces, not Beijing speech
//   as such; isolated vowels in tone 1, the apical ɿ (资) and ʅ (知) and ɛ (诶) cut from syllables. Their neutral-tone ə
//   (的) is left out: it sits on ɤ.
//  Cantonese: Zee (ICPhS 2003, "Frequency analysis of the vowels in Cantonese"), Table 3, 50 men and 50 women, Hong Kong
//   university students, the seven long vowels in (C)Vː syllables on tone 55, midpoint. His short vowels ɪ ʊ ɐ are tabled
//   for men only and left out; ɵ isn't measured there.
//  Shanghainese: Ye (2023, ResMA thesis, University of Amsterdam), Tables 6 and 7, 12 women and 11 men born after 1995,
//   the ten open-syllable monophthongs at the midpoint (the five glottal-ended ones left out). F1 and F2 only, so F3 is
//   Mandarin's for the matching vowel (Meng et al.; ø takes y's, e and ɛ take ɛ's, ɔ takes o's), only roughly right.
// Russian (2026-12-21, David: "How can we get a Russian source"): Halle (1971, The Sound Pattern of Russian, 2nd ed.,
//  pp. 169–174) as Ivanova (2018, PhD, University of Georgia, Table 2.14) reprints it: F1 F2 F3 of the five vowels i e a o u
//  after p and b, the mean of two men, and one woman. A thin sample, and no ы /ɨ/ (Halle gives it no values), nor the
//  unstressed or palatalised variants. Key words are ordinary words with the stressed vowel.
export const LANGS = [
  { id:'sv', name:'Swedish', src:'SwehVd, Stockholm (Persson 2024)', vowels: [
    ['sv-i', 'sv iː', 'iː', 'sil', 308, 1923, 2966, 372, 2099, 3197],
    ['sv-y', 'sv yː', 'yː', 'syl', 296, 1875, 2865, 354, 2015, 3300],
    ['sv-e', 'sv eː', 'eː', 'hel', 362, 2236, 2714, 391, 2564, 3119],
    ['sv-ae', 'sv ɛː', 'ɛː', 'häl', 696, 1589, 2483, 801, 1820, 2787],
    ['sv-oe', 'sv øː', 'øː', 'hög', 553, 1335, 2373, 644, 1543, 2684],
    ['sv-uu', 'sv ʉː', 'ʉː', 'ful', 331, 1583, 2336, 390, 1778, 2641],
    ['sv-a', 'sv ɑː', 'ɑː', 'hal', 582, 862, 2681, 656, 1024, 2882],
    ['sv-o', 'sv oː', 'oː', 'hål', 401, 637, 2707, 411, 675, 2940],
    ['sv-u', 'sv uː', 'uː', 'bo', 353, 731, 2591, 399, 767, 2843] ] },
  { id:'es', name:'Spanish', src:'Madrid (Chládková et al. 2011)', vowels: [
    ['es-i', 'es i', 'i', 'sí', 327, 2195, 3000, 400, 2560, 3372],
    ['es-e', 'es e', 'e', 'mesa', 464, 1832, 2691, 531, 2159, 3047],
    ['es-a', 'es a', 'a', 'casa', 658, 1389, 2522, 801, 1691, 2815],
    ['es-o', 'es o', 'o', 'todo', 488, 1003, 2459, 568, 1155, 2828],
    ['es-u', 'es u', 'u', 'luna', 361, 799, 2343, 431, 921, 2735] ] },
  { id:'fr', name:'French', src:'Calliope (1989), via Gendrot & Adda-Decker 2005', vowels: [
    ['fr-i', 'fr i', 'i', 'si', 300, 2050, 2784, 350, 2400, 3130],
    ['fr-y', 'fr y', 'y', 'su', 300, 1800, 2425, 350, 2050, 2745],
    ['fr-e', 'fr e', 'e', 'thé', 350, 1950, 2545, 450, 2300, 2860],
    ['fr-eh', 'fr ɛ', 'ɛ', 'lait', 450, 1700, 2490, 650, 2000, 2800],
    ['fr-a', 'fr a', 'a', 'patte', 650, 1300, 2438, 750, 1550, 2735],
    ['fr-oe', 'fr œ', 'œ', 'peur', 500, 1450, 2440, 550, 1650, 2715],
    ['fr-eu', 'fr ø', 'ø', 'peu', 400, 1450, 2405, 450, 1650, 2687],
    ['fr-aw', 'fr ɔ', 'ɔ', 'porte', 550, 1050, 2420, 600, 1200, 2743],
    ['fr-o', 'fr o', 'o', 'peau', 400, 900, 2477, 450, 950, 2790],
    ['fr-u', 'fr u', 'u', 'fou', 350, 850, 2470, 350, 850, 2742] ] },
  { id:'de', name:'German', src:'Kiel Corpus (Pätzold & Simpson 1997)', vowels: [
    ['de-i', 'de iː', 'iː', 'Lied', 290, 1986, 2493, 329, 2316, 2796],
    ['de-y', 'de yː', 'yː', 'Tür', 310, 1505, 2205, 342, 1667, 2585],
    ['de-e', 'de eː', 'eː', 'See', 372, 1879, 2486, 431, 2241, 2871],
    ['de-eh', 'de ɛ', 'ɛ', 'Bett', 498, 1639, 2451, 592, 1944, 2867],
    ['de-oe', 'de øː', 'øː', 'schön', 375, 1458, 2220, 434, 1646, 2573],
    ['de-a', 'de aː', 'aː', 'Tal', 639, 1225, 2477, 779, 1347, 2785],
    ['de-o', 'de oː', 'oː', 'Boot', 380, 907, 2415, 438, 953, 2835],
    ['de-u', 'de uː', 'uː', 'gut', 309, 961, 2366, 350, 1048, 2760] ] },
  { id:'nl', name:'Dutch', src:'Netherlands (Adank, van Hout & Smits 2004)', vowels: [
    ['nl-i', 'nl i', 'i', 'ziek', 278, 2162, 2665, 294, 2524, 2911],
    ['nl-ih', 'nl ɪ', 'ɪ', 'pit', 361, 1919, 2536, 399, 2276, 2883],
    ['nl-e', 'nl eː', 'eː', 'zee', 415, 1887, 2545, 452, 2241, 2890],
    ['nl-eh', 'nl ɛ', 'ɛ', 'pet', 475, 1739, 2492, 535, 1990, 2871],
    ['nl-aa', 'nl aː', 'aː', 'maan', 670, 1425, 2485, 912, 1572, 2852],
    ['nl-a', 'nl ɑ', 'ɑ', 'man', 578, 1172, 2435, 758, 1280, 2895],
    ['nl-aw', 'nl ɔ', 'ɔ', 'pot', 402, 821, 2851, 419, 918, 3013],
    ['nl-o', 'nl oː', 'oː', 'boot', 444, 1015, 2258, 485, 1078, 2489],
    ['nl-u', 'nl u', 'u', 'boek', 259, 805, 2253, 286, 938, 2736],
    ['nl-y', 'nl y', 'y', 'muur', 259, 1734, 2205, 305, 1918, 2635],
    ['nl-yh', 'nl ʏ', 'ʏ', 'put', 366, 1595, 2345, 417, 1830, 2711],
    ['nl-oe', 'nl øː', 'øː', 'neus', 407, 1544, 2254, 468, 1726, 2574] ] },
  { id:'ko', name:'Korean', src:'Seoul (Yang 1996)', vowels: [
    ['ko-i', 'ko i', 'i', '이', 341, 2219, 3047, 344, 2814, 3471],
    ['ko-y', 'ko y', 'y', '위', 338, 2114, 2729, 373, 2704, 3222],
    ['ko-e', 'ko e', 'e', '에', 490, 1968, 2644, 650, 2377, 3068],
    ['ko-ae', 'ko ɛ', 'ɛ', '애', 591, 1849, 2597, 677, 2285, 3063],
    ['ko-oe', 'ko ø', 'ø', '외', 459, 1817, 2468, 602, 2195, 3013],
    ['ko-ii', 'ko ɯ', 'ɯ', '으', 405, 1488, 2497, 447, 1703, 2997],
    ['ko-a', 'ko a', 'a', '아', 738, 1372, 2573, 986, 1794, 2957],
    ['ko-uh', 'ko ʌ', 'ʌ', '어', 608, 1121, 2683, 765, 1371, 3009],
    ['ko-o', 'ko o', 'o', '오', 448, 945, 2674, 499, 1029, 3068],
    ['ko-u', 'ko u', 'u', '우', 369, 981, 2565, 422, 1021, 3024] ] },
  { id:'tr', name:'Turkish', src:'Standard Turkish (Malkoç 2009)', vowels: [
    ['tr-i', 'tr i', 'i', 'il', 306, 2111, 2897, 430, 2591, 3325],
    ['tr-y', 'tr y', 'y', 'üç', 333, 1769, 2337, 424, 1938, 2742],
    ['tr-e', 'tr e', 'e', 'el', 470, 1866, 2563, 578, 2205, 2961],
    ['tr-oe', 'tr ø', 'ø', 'göl', 469, 1510, 2439, 543, 1636, 2764],
    ['tr-ii', 'tr ɯ', 'ɯ', 'ılık', 396, 1500, 2479, 492, 1629, 2976],
    ['tr-a', 'tr a', 'a', 'at', 642, 1128, 2714, 771, 1338, 2998],
    ['tr-o', 'tr o', 'o', 'ok', 483, 860, 2733, 564, 959, 2976],
    ['tr-u', 'tr u', 'u', 'uç', 379, 980, 2490, 452, 961, 2940] ] },
  { id:'ja', name:'Japanese', src:'Tokyo (Yazawa & Kondo 2019)', vowels: [
    ['ja-i', 'ja iː', 'iː', 'いい', 306, 2293, 3000, 355, 2794, 3372],
    ['ja-e', 'ja eː', 'eː', 'ええ', 460, 2043, 2691, 555, 2378, 3047],
    ['ja-a', 'ja aː', 'aː', 'ああ', 744, 1237, 2522, 889, 1474, 2815],
    ['ja-o', 'ja oː', 'oː', 'おお', 455, 813, 2459, 535, 996, 2828],
    ['ja-u', 'ja ɯː', 'ɯː', 'うう', 352, 1442, 2343, 459, 1653, 2735] ] },
  { id:'fi', name:'Finnish', src:'Tampere (Kuronen 2000)', vowels: [   // men's only: women's scaled, as the accents'
    ['fi-i', 'fi iː', 'iː', 'viila', 319, 2155, 3070],
    ['fi-y', 'fi yː', 'yː', 'kyy', 326, 1633, 2195],
    ['fi-e', 'fi eː', 'eː', 'tee', 468, 1838, 2904],
    ['fi-oe', 'fi øː', 'øː', 'miljöö', 459, 1608, 2330],
    ['fi-ae', 'fi æː', 'æː', 'pää', 578, 1485, 2535],
    ['fi-a', 'fi ɑː', 'ɑː', 'maa', 595, 1287, 2349],
    ['fi-o', 'fi oː', 'oː', 'toope', 482, 1137, 2315],
    ['fi-u', 'fi uː', 'uː', 'puu', 345, 749, 2258] ] },
  { id:'zh', name:'Mandarin', src:'Standard Mandarin (Meng, Chen & Li 2006)', vowels: [
    ['zh-i', 'zh i', 'i', '衣', 279, 2240, 3168, 311, 2871, 3882],
    ['zh-y', 'zh y', 'y', '鱼', 280, 1992, 2331, 305, 2411, 2813],
    ['zh-zi', 'zh ɿ', 'ɿ', '资', 355, 1410, 2702, 399, 1762, 3271],
    ['zh-zhi', 'zh ʅ', 'ʅ', '知', 351, 1719, 2316, 416, 2092, 2805],
    ['zh-eh', 'zh ɛ', 'ɛ', '诶', 705, 1789, 2656, 856, 2119, 3159],
    ['zh-a', 'zh a', 'a', '啊', 795, 1168, 2945, 952, 1371, 3444],
    ['zh-e', 'zh ɤ', 'ɤ', '鹅', 501, 1163, 2736, 622, 1334, 3358],
    ['zh-o', 'zh o', 'o', '喔', 532, 817, 2949, 654, 947, 3410],
    ['zh-u', 'zh u', 'u', '乌', 342, 701, 2800, 354, 762, 3432] ] },
  { id:'yue', name:'Cantonese', src:'Hong Kong (Zee 2003)', vowels: [
    ['yue-i', 'yue iː', 'iː', '衣', 265, 2369, 3327, 334, 2850, 3631],
    ['yue-y', 'yue yː', 'yː', '魚', 298, 2026, 2400, 379, 2254, 2874],
    ['yue-eh', 'yue ɛː', 'ɛː', '些', 534, 2104, 2810, 715, 2446, 3269],
    ['yue-oe', 'yue œː', 'œː', '靴', 526, 1453, 2471, 718, 1702, 2978],
    ['yue-a', 'yue aː', 'aː', '蝦', 805, 1241, 2818, 1019, 1488, 3239],
    ['yue-aw', 'yue ɔː', 'ɔː', '歌', 537, 844, 2873, 715, 1045, 3120],
    ['yue-u', 'yue uː', 'uː', '烏', 329, 698, 2711, 319, 806, 3172] ] },
  { id:'wuu', name:'Shanghainese', src:'Shanghai, younger speakers (Ye 2023)', vowels: [   // F3 borrowed from Mandarin's
    ['wuu-i', 'wuu i', 'i', '底', 273, 2321, 3168, 354, 2575, 3882],
    ['wuu-y', 'wuu y', 'y', '举', 300, 1893, 2331, 378, 2174, 2813],
    ['wuu-e', 'wuu e', 'e', '对', 418, 2132, 2656, 482, 2344, 3159],
    ['wuu-oe', 'wuu ø', 'ø', '短', 336, 1625, 2331, 411, 1856, 2813],
    ['wuu-eh', 'wuu ɛ', 'ɛ', '胆', 485, 2030, 2656, 557, 2274, 3159],
    ['wuu-a', 'wuu ɑ', 'ɑ', '太', 901, 1305, 2945, 1012, 1475, 3444],
    ['wuu-e2', 'wuu ɤ', 'ɤ', '斗', 433, 1337, 2736, 487, 1338, 3358],
    ['wuu-aw', 'wuu ɔ', 'ɔ', '宝', 496, 775, 2949, 567, 853, 3410],
    ['wuu-o', 'wuu o', 'o', '把', 358, 691, 2949, 415, 720, 3410],
    ['wuu-u', 'wuu u', 'u', '赌', 343, 796, 2800, 394, 834, 3432] ] },
  { id:'ru', name:'Russian', src:'Halle 1971 (via Ivanova 2018)', vowels: [   // 2 men, 1 woman; no ы
    ['ru-i', 'ru i', 'i', 'пить', 234, 2009, 2741, 294, 2500, 3050],
    ['ru-e', 'ru e', 'e', 'это', 506, 1884, 2453, 613, 2200, 3006],
    ['ru-a', 'ru a', 'a', 'мама', 731, 1297, 2231, 838, 1525, 2550],
    ['ru-o', 'ru o', 'o', 'кот', 419, 797, 2197, 488, 963, 2513],
    ['ru-u', 'ru u', 'u', 'суп', 259, 566, 2206, 350, 850, 2888] ] },
];
// Accents of the British Isles (2026-12-21, David: "Let's focus on the most common British isles dialects"): seven of the
// thirteen accents in Ferragne & Pellegrino (2010, JIPA 40, "Formant frequencies of vowels in 13 accents of the British
// Isles"), Table 3: the median F1 and F2 at the vowel's midpoint of the eleven hVd words, men only (6–11 a town; the
// Accents of the British Isles corpus). Southern England (London), the Midlands (Birmingham), the North (Liverpool),
// Wales (Denbigh), Scotland (Glasgow), Ireland (Dublin) and Ulster (Belfast); left out: Truro (two speakers), Newcastle
// (two, and its NURSE F1 is misprinted), Lowestoft, Hull, Burnley and Elgin, which the same table would add.
// What the paper doesn't give is borrowed, and only approximately right:
//  F3 is the matching American vowel's (Hillenbrand), NURSE's the mean of eh's and uh's (the American one is r-coloured);
//   so the r of Glasgow, Dublin and Belfast's NURSE and START (an F3 dip) isn't there.
//  Women's values are the men's scaled formant by formant by how far Hillenbrand's women sit from his men (as children's are).
// The symbols are the lexical sets' (Wells 1982: FLEECE iː, KIT ɪ … as SSBE writes them), the same in every accent, so
// the place on the chart is what tells them apart: Liverpool's STRUT "ʌ" sits on FOOT, Glasgow's FOOT and GOOSE together.
const HVD = [['heed', 'iː', 'ee'], ['hid', 'ɪ', 'ih'], ['head', 'ɛ', 'eh'], ['had', 'æ', 'ae'], ['hard', 'ɑː', 'ah'], ['hod', 'ɒ', 'aw'],
  ['hoard', 'ɔː', 'aw'], ['hood', 'ʊ', 'uu'], ["who'd", 'uː', 'oo'], ['Hudd', 'ʌ', 'uh'], ['heard', 'ɜː', 'eh uh']];
const EN3 = ids => Math.round(ids.split(' ').reduce((a, id) => a + VOWELS.find(v => v[0] === id)[6], 0) / ids.split(' ').length);
const accent = (id, name, src, f1, f2) => ({ id, name, src, accent:'bi', vowels: HVD.map(([w, ipa, en], i) =>
  [id + '-' + w.replace(/\W/g, '').toLowerCase(), id + ' ' + ipa, ipa, w, f1[i], f2[i], EN3(en)]) });
export const ACCENTS = [   //           heed  hid  head  had  hard  hod  hoard hood who'd Hudd heard
  accent('sse', 'Southern English', 'London (Ferragne & Pellegrino 2010)',
    [273, 386, 527, 751, 655, 552, 452, 397, 291, 623, 527], [2289, 2038, 1801, 1558, 1044, 986, 793, 1550, 1672, 1370, 1528]),
  accent('brm', 'Birmingham', 'Birmingham (Ferragne & Pellegrino 2010)',
    [289, 350, 502, 679, 639, 576, 454, 414, 318, 482, 491], [2219, 2058, 1811, 1479, 1103, 1293, 882, 1194, 1620, 1246, 1573]),
  accent('lvp', 'Liverpool', 'Liverpool (Ferragne & Pellegrino 2010)',
    [299, 465, 607, 730, 638, 599, 536, 491, 328, 496, 488], [2211, 1854, 1631, 1393, 1200, 1182, 1033, 1126, 1690, 1130, 1796]),
  accent('nwa', 'North Wales', 'Denbigh (Ferragne & Pellegrino 2010)',
    [276, 444, 596, 762, 767, 612, 541, 493, 283, 545, 471], [2280, 1925, 1733, 1415, 1300, 1056, 954, 1172, 999, 1540, 1567]),
  accent('gla', 'Glasgow', 'Glasgow (Ferragne & Pellegrino 2010)',
    [301, 446, 473, 636, 693, 530, 463, 327, 345, 480, 543], [2164, 1780, 2046, 1490, 1178, 1215, 973, 1723, 1751, 1545, 1561]),
  accent('roi', 'Dublin', 'Dublin (Ferragne & Pellegrino 2010)',
    [276, 420, 561, 709, 639, 674, 495, 484, 317, 509, 529], [2247, 1912, 1831, 1510, 1491, 1214, 1100, 1212, 1555, 1209, 1552]),
  accent('uls', 'Belfast', 'Belfast (Ferragne & Pellegrino 2010)',
    [279, 413, 573, 681, 642, 614, 480, 334, 376, 466, 537], [2200, 1813, 1825, 1495, 1347, 1183, 1097, 1747, 1754, 1329, 1553]),
];
// North America (2026-12-21, David: "What about adding a few southern American dialects and Canadian dialects as well!!"):
// Edmonton, Alberta, from Thomson (2007, PhD dissertation, University of Alberta), the native speakers' mean F1 F2 F3 for
// men and women as the phonTools package (Barreda) carries them (its data set t07). Ten vowels: Canadian English has one
// vowel for cot and caught (the low-back merger), so hod and hawed are one ɑ; e and o as American English writes them.
// The chart's own vowels are Hillenbrand's Michigan speakers, so Edmonton overlaid on them is Canadian beside Inland North.
// No Southern US accent yet: the published Southern data reachable from here (Clopper, Pisoni & de Jong 2005; Fox &
// Jacewicz 2009; Jacewicz, Fox & Salmons 2011; Farrington, Kendall & Fridland 2018) give plots or normalised values,
// not a table in Hz.
const NA = (id, name, src, rows) => ({ id, name, src, accent:'na', vowels: rows.map(([w, ipa, ...f]) =>
  [id + '-' + w.replace(/\W/g, '').toLowerCase(), id + ' ' + ipa, ipa, w, ...f]) });
ACCENTS.push(   //                       men F1 F2 F3        women F1 F2 F3
  NA('edm', 'Canadian', 'Edmonton (Thomson 2007)', [
    ['heed', 'i', 296, 2262, 2900, 360, 2836, 3429], ['hid', 'ɪ', 482, 1867, 2526, 530, 2250, 3013],
    ['hayed', 'e', 508, 1966, 2579, 568, 2484, 3091], ['head', 'ɛ', 596, 1717, 2467, 748, 2018, 2995],
    ['had', 'æ', 755, 1576, 2442, 989, 1827, 2869], ['hod', 'ɑ', 685, 1110, 2445, 894, 1352, 2765],
    ['hoed', 'o', 520, 1015, 2354, 634, 1263, 2870], ['hood', 'ʊ', 508, 1151, 2392, 570, 1322, 2923],
    ["who'd", 'u', 366, 1223, 2279, 411, 1525, 2766], ['Hudd', 'ʌ', 632, 1275, 2440, 774, 1480, 2770] ]),
);
LANGS.push(...ACCENTS);
for(const L of LANGS) for(const v of L.vowels) v.lang = L.id;
export const langOf = id => LANGS.find(L => L.id === id) || null;
const ALL = [...VOWELS, ...LANGS.flatMap(L => L.vowels)];
// Browsing the overlays by sound (2026-12-21, David: "Both. We need to be able to explore in any direction!", for a picker
// that finds a set by place or by what its vowels do). Every measure is from the men's F1 and F2 (the one table every set
// has), in Bark so a step means about as much high as low. American English (the chart's own, Hillenbrand) is 'en'.
const bark = f => 26.81 * f / (1960 + f) - 0.53;
export const SETS = [{ id:'en', name:'American English', src:'Michigan (Hillenbrand 1995)', vowels: VOWELS }, ...LANGS];
export const setOf = id => SETS.find(L => L.id === id) || null;
export const hullOf = P => { const p = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = []; for(const q of p){ while(lo.length > 1 && cr(lo.at(-2), lo.at(-1), q) <= 0) lo.pop(); lo.push(q); }
  for(const q of p.reverse()){ while(up.length > 1 && cr(up.at(-2), up.at(-1), q) <= 0) up.pop(); up.push(q); } return lo.slice(0, -1).concat(up.slice(0, -1)); };
const barkOf = id => setOf(id).vowels.map(v => [bark(v[5]), bark(v[4])]);
const nnMean = (A, B, self) => A.reduce((t, p, i) => t + Math.min(...B.filter((_, j) => !self || j !== i).map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))), 0) / A.length;
// How far apart two sets sound: each vowel's distance to its nearest match in the other set, averaged both ways (Bark).
export const setDistance = (a, b) => { const A = barkOf(a), B = barkOf(b); return (nnMean(A, B) + nnMean(B, A)) / 2; };
export const nearSets = (id, n = 6) => SETS.filter(L => L.id !== id).map(L => [L.id, setDistance(id, L.id)]).sort((x, y) => x[1] - y[1]).slice(0, n);
const TC = {};
export function traits(id){
  if(TC[id]) return TC[id]; const L = setOf(id), B = barkOf(id), H = hullOf(B);
  const u = L.vowels.filter(v => /^u/.test(v[2])), oo = (u.length ? u : L.vowels.filter(v => /^ɯ/.test(v[2])));
  return TC[id] = {
    oo: Math.round(Math.max(...oo.map(v => v[5]))),                                    // F2 of its /u/ (Japanese: ɯː), Hz
    area: Math.abs(H.reduce((t, a, i) => { const b = H[(i + 1) % H.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2,   // Bark²
    crowd: nnMean(B, B, true),                                                          // mean distance to the nearest vowel, Bark
    round: L.vowels.filter(v => /[yøʏœʉ]/.test(v[2])).length,                           // front rounded vowels
    n: L.vowels.length,
    far: id === 'en' ? 0 : nnMean(B, barkOf('en')),                                     // mean distance to the nearest American vowel
  };
}
// The sorts the picker offers: label, which way is first, the line that says what it measures, and how a value reads.
export const SORTS = [
  ['oo', 'oo forward', -1, 'Where the oo of “goose” sits: forward toward ee first, back last (F2 of /u/).', t => t.oo + ' Hz'],
  ['area', 'Big space', -1, 'How much of the mouth the vowels span: the area inside them, widest first.', t => t.area.toFixed(1)],
  ['crowd', 'Crowded', 1, 'How close each vowel sits to its nearest neighbour: most crowded first.', t => t.crowd.toFixed(2)],
  ['round', 'ü and ö', -1, 'Front rounded vowels (y ø ʏ œ ʉ): tongue forward, lips rounded.', t => String(t.round)],
  ['n', 'Many vowels', -1, 'How many vowels the set has.', t => String(t.n)],
  ['far', 'Unlike American', -1, 'How far each vowel sits from the nearest American one, on average: farthest first.', t => t.far.toFixed(2)],
];
// A set's vowels as a small outline: men's F2 across (front left), F1 down (close at the top), on one fixed scale for every set.
const SX = f2 => Math.log(2450 / f2) / Math.log(2450 / 680), SY = f1 => Math.log(f1 / 250) / Math.log(820 / 250);
const SH = {};
export function shapeOf(id){
  if(SH[id]) return SH[id]; const pts = setOf(id).vowels.map(v => [SX(v[5]), SY(v[4])]);
  return SH[id] = { pts, hull: hullOf(pts) };
}
export const vowelOf = id => ALL.find(v => v[0] === id) || null;
// The same vowels for adult women and for children (10–12 years), from the same study's tables: F1 F2 F3 by vowel id.
const WOMEN = { ee:[437, 2761, 3372], ih:[483, 2365, 3053], ay:[536, 2530, 3047], eh:[731, 2058, 2979], ae:[669, 2349, 2972], ah:[936, 1551, 2815],
  uh:[753, 1426, 2933], aw:[781, 1136, 2824], oh:[555, 1035, 2828], uu:[519, 1225, 2827], oo:[459, 1105, 2735] };
const CHILDREN = { ee:[452, 3081, 3702], ih:[511, 2552, 3403], ay:[564, 2656, 3323], eh:[749, 2267, 3310], ae:[717, 2501, 3289], ah:[1002, 1688, 2950],
  uh:[749, 1546, 3145], aw:[803, 1210, 2982], oh:[597, 1137, 2987], uu:[568, 1490, 3072], oo:[494, 1345, 2988] };
// Voices (2026-12-16, David: "Can we add options for different vocal ranges?"): [id, name, table, scale, the Root button's
// lowest note in Hz]. The study measured men, women and children, not singers' voice types, so within each the type is a
// scale on every formant (a longer vocal tract, lower resonances): bass ×0.94, tenor ×1.06 of the men's; alto ×0.96,
// soprano ×1.04 of the women's. Those factors are guesses in the direction voice research reports (basses' formants sit
// lower than tenors'), for the ear to settle. Baritone and Child are the tables as measured. The Root button plays in the
// octave from the last number up (bass G2…F♯3, as before).
export const VOICES = [
  ['bass', 'Bass', 'men', .94, 97.5], ['bari', 'Baritone', 'men', 1, 110], ['tenor', 'Tenor', 'men', 1.06, 130.8],
  ['alto', 'Alto', 'women', .96, 174.6], ['sop', 'Soprano', 'women', 1.04, 220], ['child', 'Child', 'children', 1, 261.6],
];
export const voiceOf = id => VOICES.find(v => v[0] === id) || VOICES[0];
// A vowel's F1 F2 F3 in a voice.
// (Another language's vowels have no children's measurements: a child's are the women's moved by how far Hillenbrand's
// children sit from his women, formant by formant, on average over the eleven vowels.)
const WOMENX = [0, 1, 2].map(i => VOWELS.reduce((a, v) => a + WOMEN[v[0]][i] / v[4 + i], 0) / VOWELS.length);
const KIDS = [0, 1, 2].map(i => Object.keys(WOMEN).reduce((a, id) => a + CHILDREN[id][i] / WOMEN[id][i], 0) / Object.keys(WOMEN).length);
export function formants(v, voice){ const [, , t, k] = voiceOf(voice); return measured(v, t).map(x => Math.round(x * k)); }
// The same for a man, a woman or a child as the study measured them (t: 'men' | 'women' | 'children'), before a voice type
// scales it: what the vowel lab (vowel-lab.html) shows, where a number has to be the paper's own.
export function measured(v, t){
  const w = v.lang && (v.length > 7 ? v.slice(7, 10) : v.slice(4, 7).map((x, i) => x * WOMENX[i]));   // (an accent has men's only)
  const f = v.lang ? (t === 'men' ? v.slice(4, 7) : t === 'women' ? w : w.map((x, i) => x * KIDS[i]))
    : t === 'women' ? WOMEN[v[0]] : t === 'children' ? CHILDREN[v[0]] : v.slice(4, 7);
  return f;
}
// The pad's space, as a vowel chart: front vowels (a high F2) on the left, back on the right; close (a low F1) at the top,
// open at the bottom. Both axes are logarithmic, and span the chosen voice's vowels with the same margins whatever the
// voice, so the chart keeps its shape and the numbers move (useVoice(), from state.js conform()). F1W/F2W hold every voice.
// With other languages shown (showLangs), the chart spans their vowels too (Swedish /oː/ sits behind every English one).
export let F1R = [270, 940], F2R = [790, 2700], VOICE = 'bass', SHOWN = [];
export const F1W = [200, 1300], F2W = [500, 3700];
const r5 = x => Math.round(x / 5) * 5;
export const shownVowels = () => [...VOWELS, ...LANGS.filter(L => SHOWN.includes(L.id)).flatMap(L => L.vowels)];
export function showLangs(ids){ SHOWN = LANGS.map(L => L.id).filter(id => ids.includes(id)); useVoice(VOICE); }
export function useVoice(id){
  VOICE = voiceOf(id)[0];
  const f = shownVowels().map(v => formants(v, VOICE)), a = f.map(x => x[0]), b = f.map(x => x[1]);
  F1R = [r5(Math.min(...a) * .79), r5(Math.max(...a) * 1.224)]; F2R = [r5(Math.min(...b) * .868), r5(Math.max(...b) * 1.163)];
}
useVoice('bass');
const lg = Math.log;
export const padOf = (f1, f2) => [lg(F2R[1] / f2) / lg(F2R[1] / F2R[0]), lg(F1R[1] / f1) / lg(F1R[1] / F1R[0])];   // → [x from left, y from bottom], 0…1
export const fromPad = (x, y) => [F1R[1] * Math.pow(F1R[0] / F1R[1], y), F2R[1] * Math.pow(F2R[0] / F2R[1], x)];  // → [F1, F2]
// F3 sharper and louder than a cascade would give (v119, David: Swedish iː, yː, ʉː "difficult to differentiate on the drone"):
// rounding lives mostly in F3, and a cascade leaves it ~20 dB under F1, where the drone has little to give. ×3 (+9.5 dB)
// over 120 Hz made ʉː about 40 % more unlike iː and yː on the Reed Shruti box (mean dB difference over the harmonics);
// iː and yː barely move, as their F1–F3 are nearly the same in the recordings (lips, not formants, part them).
const BW = [90, 110, 120], BODY = .12, TAU = .05, F3UP = 3;

// S (or a take) → the formants to play, or null (off, or outside Groove: the menu lives in Groove's Drone panel).
// S.vowel: '0' off, a vowel's id, or 'x' (a place on the pad: S.vf = 'F1.F2' in Hz).
export function vowelSpec(g){
  if(!g || g.mode !== 'groove' || !g.vowel || g.vowel === '0') return null;
  if(g.vowel === 'sol') return { f: formants(vowelOf('oh'), g.voice), name:'sol', sol:true, voice: g.voice || 'bass' };   // Solfège: the syllables set it, bar by bar
  if(g.vowel === 'pat'){ const p = sylParts(patOf(g.vpat)[0]);           // your own syllables: the first one's vowel until they start
    return { f: formants(vowelOf(p ? p.v : 'ah'), g.voice), name:'pat', sol:true, pat:true, syls: patOf(g.vpat).join(' '), per: g.vper === 's' ? 's' : 'b', voice: g.voice || 'bass' }; }
  let f1, f2, f3;
  const v = vowelOf(g.vowel);
  if(v) [f1, f2, f3] = formants(v, g.voice);
  else { const m = /^(\d{3,4})\.(\d{3,4})$/.exec(g.vf || ''); if(!m) return null; [f1, f2] = [+m[1], +m[2]]; f3 = f3Of(f1, f2, g.voice); }
  return { f: [f1, f2, f3], name: v ? v[0] : '' };
}
// F3 for a place between the vowels: the voice's own, weighted by closeness on the chart.
export function f3Of(f1, f2, voice = VOICE){
  const [x, y] = padOf(f1, f2); let s = 0, w = 0;
  for(const v of VOWELS){ const F = formants(v, voice), [vx, vy] = padOf(F[0], F[1]), d = (vx - x) ** 2 + (vy - y) ** 2;
    if(d < 1e-6) return F[2]; s += F[2] / d; w += 1 / d; }
  return Math.round(s / w);
}
// The nearest named vowel to a place on the pad, and how far (in the pad's units).
export function nearest(x, y, list = shownVowels()){
  let best = null, bd = 9;
  for(const v of list){ const F = formants(v, VOICE), [vx, vy] = padOf(F[0], F[1]), d = Math.hypot(vx - x, vy - y); if(d < bd){ bd = d; best = v; } }
  return { v: best, d: bd };
}

// ---- Solfège on the drone (Vowel ▸ Solfège, 2026-12-17, David: "formant transition times using solfège for onset
// syllables … the positions should be programmed, not played"). Each step of a ladder or progression is sung as its
// syllable: the consonant before the beat, the vowel landing on it (as singers place it), the formants gliding from the
// consonant's locus into the vowel. A consonant on a drone is only a hint of one (the source never stops, nothing closes),
// but its three cues are there: where the formants start (the locus: low for the lips, F2 near 1700 Hz for the tongue
// tip, F3 dropped for /ɹ/), how long they take to reach the vowel (a stop's 40–50 ms, a liquid's 80–110), and what the
// voice does meanwhile (a stop or a fricative silences it, a nasal or a liquid only dims it; /s/ /f/ and /t/'s release
// add a band of noise). The loci and times are textbook values for men (Delattre, Liberman & Cooper 1955; Kent & Read,
// The Acoustic Analysis of Speech), scaled with the Voice like the vowels: starting points for the ear.
//   L locus F1 F2 F3 (Hz) · pre: how long before the vowel the consonant begins (s) · amp: the voice's level during it
//   glide: locus → vowel (s, from the vowel's onset) · late: the voice's return after the onset (/t/'s aspiration)
//   noise: [centre Hz, Q, level against the drone, from, to (s, against the vowel's onset)]
export const CONS = {
  d: { ipa:'d', L:[250, 1700, 2600], pre:.055, amp:.18, glide:.04, noise:[3300, 1.2, .1, 0, .015] },
  t: { ipa:'t', L:[250, 1700, 2600], pre:.06, amp:.05, glide:.05, late:.045, noise:[3600, 1, .2, 0, .055] },
  r: { ipa:'ɹ', L:[330, 1150, 1550], pre:.06, amp:.55, glide:.11 },
  m: { ipa:'m', L:[260, 900, 2200], pre:.08, amp:.28, glide:.05 },
  f: { ipa:'f', L:[260, 900, 2200], pre:.1, amp:.08, glide:.05, noise:[4500, .6, .15, -.1, 0] },
  s: { ipa:'s', L:[260, 1700, 2600], pre:.11, amp:.08, glide:.05, noise:[6000, 2, .3, -.11, 0] },
  l: { ipa:'l', L:[350, 1000, 2700], pre:.07, amp:.45, glide:.08 },
  // for your own syllables (2026-12-17, David's warm-ups: ma me mi mo mu, nah): the same sources, the same guesses
  n: { ipa:'n', L:[250, 1700, 2600], pre:.08, amp:.28, glide:.05 },
  b: { ipa:'b', L:[250, 900, 2200], pre:.055, amp:.18, glide:.04, noise:[1500, .8, .06, 0, .012] },
  p: { ipa:'p', L:[250, 900, 2200], pre:.06, amp:.05, glide:.05, late:.045, noise:[1500, .7, .18, 0, .055] },
  g: { ipa:'g', L:[250, 1900, 2200], pre:.055, amp:.18, glide:.05, noise:[2300, 2, .12, 0, .018] },
  k: { ipa:'k', L:[250, 1900, 2200], pre:.06, amp:.05, glide:.05, late:.05, noise:[2400, 1.5, .22, 0, .06] },
  v: { ipa:'v', L:[260, 900, 2200], pre:.09, amp:.25, glide:.05, noise:[4500, .6, .12, -.09, 0] },
  z: { ipa:'z', L:[260, 1700, 2600], pre:.1, amp:.25, glide:.05, noise:[6000, 2, .3, -.1, 0] },
  w: { ipa:'w', L:[300, 700, 2200], pre:.06, amp:.55, glide:.11 },
  y: { ipa:'j', L:[280, 2200, 3000], pre:.06, amp:.6, glide:.11 },
  h: { ipa:'h', L:null, pre:.08, amp:.05, glide:.01, noise:[1500, .5, .2, -.08, 0] },   // no locus: the mouth is already the vowel's
};
// A syllable's vowel, spelled as warm-ups write it (the Italian way): a ah, e ay (Re, me), i ee, o oh, u oo; or spelled
// out: ee ih ay eh ah aw oh oo uh (ai = ay), ae for /æ/ (bat) and uu for /ʊ/ (book), the two the short spellings can't
// reach. The IPA letters work too (patOf turns them into these spellings: mɪ is mih, nʊ is nuu). The longest spelling wins (nah is n + ah, nay n + ay). Do Re Mi … read the same.
const SPELL = [['ae','ae'], ['uu','uu'], ['ee','ee'], ['ih','ih'], ['ay','ay'], ['ai','ay'], ['eh','eh'], ['ah','ah'], ['aw','aw'], ['oh','oh'], ['oo','oo'], ['uh','uh'],
  ['a','ah'], ['e','ay'], ['i','ee'], ['o','oh'], ['u','oo']];
// 'Sol' → { c: CONS.s, v:'oh' }, 'nah' → { c: CONS.n, v:'ah' }; a cluster it doesn't know takes its first letter (bra: b);
// an unknown consonant → the vowel alone; no vowel → null. What follows the vowel (Sol's l) isn't sung.
export function sylParts(syl){
  const m = /^([b-df-hj-np-tv-z]*)([aeiou].*)$/i.exec(syl || ''); if(!m) return null;
  const cs = m[1].toLowerCase(), rest = m[2].toLowerCase(), sp = SPELL.find(([w]) => rest.startsWith(w));
  return { c: CONS[cs] || CONS[cs[0]] || null, v: sp[1], syl };
}
// Your own syllables (Vowel ▸ Your syllables): up to 16 words of letters, each with a vowel ('ma me mi mo mu').
export const PATMAX = 16;
// The IPA vowels as the spellings above (2026-12-19, the Desk's picker writes the spellings; a typed ɪ ɛ æ ɑ ʌ ɔ ʊ reads the same).
const IPA = { 'ɪ':'ih', 'ɛ':'eh', 'æ':'ae', 'ɑ':'ah', 'ʌ':'uh', 'ɔ':'aw', 'ʊ':'uu', 'ɹ':'r' };
export const patOf = s => String(s || '').toLowerCase().replace(/[ɪɛæɑʌɔʊɹ]/g, ch => IPA[ch]).split(/[^a-z]+/).filter(w => w && w.length <= 6 && sylParts(w)).slice(0, PATMAX);
// The men's ah, against which a voice's loci are scaled (each formant by the voice's own ah).
const AH = [768, 1333, 2522];
export const locusOf = (c, voice, F) => { if(!c.L) return F; const a = formants(vowelOf('ah'), voice); return c.L.map((x, k) => Math.round(x * a[k] / AH[k])); };

// Where the mouth is at a moment, for a picture of what's sung (the Desk's Vowel pad, 2026-12-19, David: "indicate
// placement on the XY grid for programmed vowel patterns so we can watch them"). The same gesture say() schedules, as a
// formula: evs = the syllables [{ syl, t, room }] in time order (t: the vowel's onset), held = the vowel sounding before
// the first. → { f: F1 F2 F3, syl, i (which event, −1 = held), cons (in the consonant), amp (the voice's level, 0…1) }.
export function mouthAt(evs, pos, held, voice = VOICE){
  let i = -1, k = 1, cn = null;
  for(let j = evs.length - 1; j >= 0; j--){ const p = sylParts(evs[j].syl); if(!p) continue;
    const c = p.c, kk = Math.min(1, .35 * evs[j].room / Math.max(.05, c ? c.pre : .05));
    if(pos >= evs[j].t - (c ? c.pre * kk : 0)){ i = j; k = kk; cn = c; break; } }
  const heldP = sylParts(held);
  if(i < 0) return { f: heldP ? formants(vowelOf(heldP.v), voice) : null, syl: held, i: -1, cons: false, amp: 1 };
  const e = evs[i], p = sylParts(e.syl), F = formants(vowelOf(p.v), voice);
  if(!cn) return { f: F, syl: e.syl, i, cons: false, amp: 1 };
  const L = locusOf(cn, voice, F);
  if(pos < e.t) return { f: L, syl: e.syl, i, cons: true, amp: cn.amp };
  const a = Math.exp(-(pos - e.t) / Math.max(.003, cn.glide * k / 3)), back = pos < e.t + (cn.late || 0) * k;
  return { f: F.map((x, j) => x + (L[j] - x) * a), syl: e.syl, i, cons: back, amp: back ? cn.amp : 1 - (1 - cn.amp) * Math.exp(-(pos - e.t - (cn.late || 0) * k) / .015) };
}

// Each resonance's level: the cascade's gain at its own peak (a unity-gain two-pole resonator per formant).
const res = (F, B, f) => F * F / Math.sqrt((F * F - f * f) ** 2 + (f * B) ** 2);
function levels(f){
  const a = f.map(fk => f.reduce((p, F, j) => p * res(F, BW[j], fk), 1));
  const top = Math.max(...a); return a.map((x, k) => x / top * (k === 2 ? F3UP : 1));
}
// RBJ's constant-peak bandpass (Web Audio's 'bandpass'), as a complex gain at f.
function bpAt(F, Q, f, sr){
  const w0 = 2 * Math.PI * F / sr, al = Math.sin(w0) / (2 * Q), w = 2 * Math.PI * f / sr;
  const c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const nr = al - al * c2, ni = al * s2;                                   // b0 + b2 e^-2jw, b0 = α, b2 = −α
  const dr = 1 + al - 2 * Math.cos(w0) * c1 + (1 - al) * c2, di = 2 * Math.cos(w0) * s1 - (1 - al) * s2;
  const m = dr * dr + di * di; return [(nr * dr + ni * di) / m, (ni * dr - nr * di) / m];
}
const SIGN = [1, -1, 1];
// The wet path's complex gain at f (before the loudness match).
function wetAt(f, a, hz, sr){
  let re = BODY, im = 0;
  for(let k = 0; k < 3; k++){ const [r, i] = bpAt(f[k], f[k] / BW[k], hz, sr); re += SIGN[k] * a[k] * r; im += SIGN[k] * a[k] * i; }
  return [re, im];
}
// The wet level that matches a −6 dB/octave source's loudness (harmonics of 97 Hz up to 8 kHz).
function makeup(f, a, sr){
  let pd = 0, pw = 0;
  for(let n = 1; n * 97 < 8000; n++){ const [r, i] = wetAt(f, a, n * 97, sr), s = 1 / (n * n); pd += s; pw += (r * r + i * i) * s; }
  return Math.min(8, Math.sqrt(pd / pw));
}
// The response in dB at each frequency (for a picture, and for checks): what the mouth does to the drone.
export function vowelResponse(spec, hzs, sr = 48000){
  const f = spec.f, a = levels(f), g = makeup(f, a, sr);
  return hzs.map(hz => { const [r, i] = wetAt(f, a, hz, sr); return 20 * Math.log10(Math.max(1e-6, g * Math.hypot(r, i))); });
}

// The filter on any context. set(spec, now) glides to a vowel (or to dry with null); a drag on the pad glides with it.
// live: also match the loudness to what's actually playing (match(), a few times a second). The fixed match above
// assumes a full series of harmonics; the drone's real spectrum is a few strong ones (the Shruti box is 2·3·4), so a
// formant landing on one made the vowel up to 6 dB louder than the dry drone (measured on the Reed Shruti box). Live,
// `trim` follows the ratio of what goes in to what comes out, so a vowel is as loud as the drone without it, whatever the
// drone; a move on the pad is still heard as it is, and settles over about a second. A file keeps the fixed match.
// say(syl, at, room, voice): a syllable whose vowel lands at `at` (the bar line), squeezed into `room` seconds if a step
// is short; hold(syl, voice) puts a syllable's vowel on now; hush() drops what's scheduled and puts the voice back.
// noise: the consonants' noise is measured against the drone (live: its level as heard; a file: `level`).
export function makeVowel(c, live, level = .12){
  const input = c.createGain(), out = c.createGain(), dry = c.createGain(), wet = c.createGain(), body = c.createGain(), trim = c.createGain();
  const env = c.createGain();                                           // the voice's level: a consonant dims or silences it
  input.connect(dry).connect(env); wet.connect(trim).connect(env); env.connect(out); body.connect(wet); body.gain.value = BODY;
  // the consonants' noise: seeded white noise (the same every time) → a bandpass → its envelope → the drone's level
  const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0);
  let seed = 0x5eed; for(let i = 0; i < nd.length; i++){ seed = (seed * 1664525 + 1013904223) >>> 0; nd[i] = seed / 2147483648 - 1; }
  const nf = c.createBiquadFilter(), ng = c.createGain(), nlev = c.createGain();
  nf.type = 'bandpass'; ng.gain.value = 0; nlev.gain.value = level;
  nf.connect(ng).connect(nlev).connect(out);
  let aIn = null, aOut = null, bIn, bOut, on = false, t = 1;
  if(live){ aIn = c.createAnalyser(); aOut = c.createAnalyser(); aIn.fftSize = aOut.fftSize = 4096;
    bIn = new Float32Array(4096); bOut = new Float32Array(4096); }
  const power = (a, b) => { a.getFloatTimeDomainData(b); let s = 0; for(let i = 0; i < b.length; i++) s += b[i] * b[i]; return s / b.length; };
  wet.gain.value = 0;
  const bp = [0, 1, 2].map(k => { const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass';
    f.frequency.value = [500, 1500, 2500][k]; f.Q.value = 5; g.gain.value = 0; f.connect(g).connect(wet); return { f, g }; });
  // The filter is wired only while a vowel is on (2026-12-20 performance audit): off, the drone passes the dry gain
  // alone, and the formant filters, the analysers and the consonants' noise take no audio-thread time (they ran in every
  // context, Noise overnight included). Off waits for the dry/wet glide before it unplugs, so nothing clicks.
  let wired = false, nsrc = null, unwire = 0;
  const wire = yes => {
    clearTimeout(unwire); unwire = 0;
    if(yes === wired) return; wired = yes;
    const ins = [body, ...bp.map(b => b.f), ...(aIn ? [aIn] : [])];
    if(yes){
      for(const n of ins) input.connect(n); if(aOut) trim.connect(aOut);
      nsrc = c.createBufferSource(); nsrc.buffer = nb; nsrc.loop = true; nsrc.connect(nf); nsrc.start();
    } else {
      for(const n of ins) try{ input.disconnect(n); }catch(e){} if(aOut) try{ trim.disconnect(aOut); }catch(e){}
      if(nsrc){ try{ nsrc.stop(); nsrc.disconnect(); }catch(e){} nsrc = null; }
    }
  };
  const glide = (p, v, at, now) => { if(now){ p.cancelScheduledValues(0); p.value = v; } else { p.cancelScheduledValues(at); p.setTargetAtTime(v, at, TAU); } };
  return {
    input, out,
    match(){
      if(!aIn || !on || c.state !== 'running') return;
      const pi = power(aIn, bIn), po = power(aOut, bOut);
      if(pi < 1e-7 || po < 1e-9) return;                                   // nothing playing: leave it
      nlev.gain.setTargetAtTime(Math.sqrt(pi), c.currentTime, .3);         // the consonants' noise follows the drone's level
      t = Math.max(.35, Math.min(2.8, t * Math.pow(pi / po, .25)));       // half the way there (in dB) each read
      trim.gain.setTargetAtTime(t, c.currentTime, .3);
    },
    set(spec, now){
      const at = c.currentTime; on = !!spec;
      if(!spec){ glide(dry.gain, 1, at, now); glide(wet.gain, 0, at, now);
        if(now) wire(false); else if(wired && !unwire) unwire = setTimeout(() => { unwire = 0; if(!on) wire(false); }, 600);
        return; }
      wire(true);
      const f = spec.f, a = levels(f), g = makeup(f, a, c.sampleRate);
      bp.forEach((b, k) => { glide(b.f.frequency, f[k], at, now); glide(b.f.Q, f[k] / BW[k], at, now); glide(b.g.gain, SIGN[k] * a[k], at, now); });
      glide(dry.gain, 0, at, now); glide(wet.gain, g, at, now);
    },
    say(syl, at, room = 1, voice = VOICE){
      const p = sylParts(syl); if(!p) return;
      wire(true);
      const F = formants(vowelOf(p.v), voice), cn = p.c, k = Math.min(1, .35 * room / Math.max(.05, cn ? cn.pre : .05));
      const t1 = Math.max(c.currentTime, at - (cn ? cn.pre * k : 0));
      const all = [...bp.flatMap(b => [b.f.frequency, b.f.Q, b.g.gain]), wet.gain, dry.gain, env.gain, ng.gain, nf.frequency, nf.Q];
      all.forEach(q => q.cancelScheduledValues(Math.max(c.currentTime, t1 - .02)));
      const to = (f, t, tau) => { const a = levels(f), g = makeup(f, a, c.sampleRate);
        bp.forEach((b, j) => { b.f.frequency.setTargetAtTime(f[j], t, tau); b.f.Q.setTargetAtTime(f[j] / BW[j], t, tau); b.g.gain.setTargetAtTime(SIGN[j] * a[j], t, tau); });
        wet.gain.setTargetAtTime(g, t, tau); dry.gain.setTargetAtTime(0, t, tau); };
      if(cn){
        const t0 = Math.max(c.currentTime, t1 - .015);
        to(locusOf(cn, voice, F), t0, .008);                                  // into the consonant: the formants to its locus
        env.gain.setTargetAtTime(cn.amp, t0, .008);                        // and the voice dims (a nasal, a liquid) or stops
        if(cn.noise){ const [fc, q, lv, a, b] = cn.noise, s = Math.max(c.currentTime, at + a * k), e = Math.max(s + .004, at + b * k);
          nf.frequency.setValueAtTime(fc, Math.max(c.currentTime, s - .01)); nf.Q.setValueAtTime(q, Math.max(c.currentTime, s - .01));
          // the noise's level against the drone: white noise through this band is about .58·√(band / Nyquist) loud
          ng.gain.setTargetAtTime(lv / (.58 * Math.sqrt(Math.min(1, fc / q / (c.sampleRate / 2)))), s, cn.late || a < 0 ? .012 : .006); ng.gain.setTargetAtTime(0, e, .015); }   // eased in and out (v108: the bursts' attack was too sharp)
        to(F, at, cn.glide * k / 3);                                       // the release: locus → vowel, ~95 % there after `glide`
        env.gain.setTargetAtTime(1, at + (cn.late || 0) * k, .015);
      } else { to(F, at, .02); env.gain.setTargetAtTime(1, at, .008); }
    },
    hold(syl, voice = VOICE){ const p = sylParts(syl); if(p) this.set({ f: formants(vowelOf(p.v), voice) }); },
    hush(){
      const now = c.currentTime;
      for(const q of [...bp.flatMap(b => [b.f.frequency, b.f.Q, b.g.gain]), wet.gain, dry.gain, env.gain, ng.gain, nf.frequency, nf.Q]){
        if(q.cancelAndHoldAtTime) q.cancelAndHoldAtTime(now); else { q.cancelScheduledValues(now); q.setValueAtTime(q.value, now); } }
      try{ env.gain.setTargetAtTime(1, now + 1 / c.sampleRate, .01); ng.gain.setTargetAtTime(0, now + 1 / c.sampleRate, .01); }catch(e){}
    },
  };
}
