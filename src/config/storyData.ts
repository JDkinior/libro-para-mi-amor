export interface StoryPageData {
  id: number;
  roman: string;
  text: string;
  illustrationPath: string;
  radiantPortraitEffect?: boolean;
}

export const BOOK_META = {
  title: 'Nuestra Historia',
  subtitle: 'Para mi amor',
  dedication: 'Un cuento real',
} as const;

export const STORY_PAGES: StoryPageData[] = [
  {
    id: 1,
    roman: 'I',
    text: 'Érase una vez una chica muy linda la cual admiraba la fauna que le rodeaba',
    illustrationPath: './illustrations/page-01.png',
  },
  {
    id: 2,
    roman: 'II',
    text: 'A pesar de ser muy dulce vivía con dolor, ¿una persona le hizo daño o tal vez un favor?',
    illustrationPath: './illustrations/page-02.png',
  },
  {
    id: 3,
    roman: 'III',
    text: 'Un día mientras caminaba y lloraba chocó contra un muchacho igualmente distraído',
    illustrationPath: './illustrations/page-03.png',
  },
  {
    id: 4,
    roman: 'IV',
    text: 'Al verla a los ojos vio su dolor, pero ella sonrió y continuó con su camino',
    illustrationPath: './illustrations/page-04.png',
  },
  {
    id: 5,
    roman: 'V',
    text: 'Sin saberlo eso fue el inicio de algo que ninguno esperaba, iniciaron a hablar',
    illustrationPath: './illustrations/page-05.png',
  },
  {
    id: 6,
    roman: 'VI',
    text: 'La chica quien parecía fría resultó ser dulce y cariñosa, y el muchacho le correspondió',
    illustrationPath: './illustrations/page-06.png',
  },
  {
    id: 7,
    roman: 'VII',
    text: 'Que algo sea común no significa que no sea especial... el dolor de la chica fue desapareciendo',
    illustrationPath: './illustrations/page-07.png',
  },
  {
    id: 8,
    roman: 'VIII',
    text: 'La curiosidad se convirtió en aprecio, el aprecio en emoción y la emoción en amor',
    illustrationPath: './illustrations/page-08.png',
  },
  {
    id: 9,
    roman: 'IX',
    text: 'Pero el chico tenía dudas, ¿y si no dura? ¿y si me lastima? ¿y si dejo de interesarle?',
    illustrationPath: './illustrations/page-09.png',
  },
  {
    id: 10,
    roman: 'X',
    text: 'Todo continuó con normalidad, salían, compartían y se enamoraban',
    illustrationPath: './illustrations/page-10.png',
  },
  {
    id: 11,
    roman: 'XI',
    text: 'Un día el chico cometió un error, pensó que sería juzgado pero fue entendido',
    illustrationPath: './illustrations/page-11.png',
  },
  {
    id: 12,
    roman: 'XII',
    text: 'Ese día entendió que ella era especial, que esa linda chica tenía un brillo único',
    illustrationPath: './illustrations/page-12.png',
  },
  {
    id: 13,
    roman: 'XIII',
    text: '¿Y quieres saber qué fue de ellos?... pues',
    illustrationPath: './illustrations/page-13.png',
  },
];
