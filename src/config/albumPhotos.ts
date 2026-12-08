export interface AlbumPhoto {
  id: string;
  /** Ruta relativa en public/photos/, por ejemplo './photos/foto-01.jpg'. Si se omite, se muestra un marco romántico de recuerdo. */
  src?: string;
  caption: string;
  date?: string;
  rotationDeg: number;
  tapeColor: string;
}

export const PHOTOS_PER_ALBUM_PAGE = 4;

/**
 * Añade o edita aquí tus fotos reales cuando las copies en public/photos/
 * El libro creará automáticamente las páginas de álbum necesarias (4 fotos por página).
 */
export const ALBUM_PHOTOS: AlbumPhoto[] = [
  {
    id: 'recuerdo-1',
    src: './photos/foto-01.jpg',
    caption: 'Nuestro primer recuerdo',
    date: 'El comienzo',
    rotationDeg: -4.2,
    tapeColor: '#e6c186',
  },
  {
    id: 'recuerdo-2',
    src: './photos/foto-02.jpg',
    caption: 'Tu sonrisa favorita',
    date: 'Momentos juntos',
    rotationDeg: 3.5,
    tapeColor: '#dea3ac',
  },
  {
    id: 'recuerdo-3',
    src: './photos/foto-03.jpg',
    caption: 'Un día inolvidable',
    date: 'Siempre especial',
    rotationDeg: 2.8,
    tapeColor: '#b5caa9',
  },
  {
    id: 'recuerdo-4',
    src: './photos/foto-04.jpg',
    caption: 'Nuestro lugar especial',
    date: 'Tú y yo',
    rotationDeg: -3.6,
    tapeColor: '#e6c186',
  },
  {
    id: 'recuerdo-5',
    src: './photos/foto-05.jpg',
    caption: 'Cada risa contigo',
    date: 'Magia pura',
    rotationDeg: -2.9,
    tapeColor: '#dea3ac',
  },
  {
    id: 'recuerdo-6',
    src: './photos/foto-06.jpg',
    caption: 'Mi persona favorita',
    date: 'Brillo único',
    rotationDeg: 4.1,
    tapeColor: '#b5caa9',
  },
  {
    id: 'recuerdo-7',
    src: './photos/foto-07.jpg',
    caption: 'Brillando juntos',
    date: 'Nuestra historia',
    rotationDeg: 3.1,
    tapeColor: '#e6c186',
  },
  {
    id: 'recuerdo-8',
    src: './photos/foto-08.jpg',
    caption: 'Y los que faltan...',
    date: 'Feliz mes, mi amor',
    rotationDeg: -3.4,
    tapeColor: '#dea3ac',
  },
];
