import type { Translation } from '../i18n-types'

const cs: Translation = {
  app: {
    untitledGraph: 'Nepojmenovaný graf',
    examples: 'Ukázky',
    loadingEngine: 'Načítání matematického jádra…',
    engineErrorTitle: 'Nepodařilo se spustit matematické jádro',
    language: 'Jazyk',
  },
  sidebar: {
    addExpression: 'Přidat výraz',
    undo: 'Zpět',
    redo: 'Znovu',
    editList: 'Upravit seznam',
    doneEditing: 'Hotovo',
    hideList: 'Skrýt seznam výrazů',
    showList: 'Zobrazit seznam výrazů',
    expressionPlaceholder: 'Zadejte výraz, např. f(x) = sin(x)',
    showKeypad: 'Zobrazit klávesnici',
    hideKeypad: 'Skrýt klávesnici',
    deleteObject: 'Smazat',
    deleteAll: 'Smazat vše',
    hideObject: 'Skrýt',
    showObject: 'Zobrazit',
    styleOptions: 'Možnosti stylu',
    playSlider: 'Spustit animaci',
    pauseSlider: 'Pozastavit animaci',
    sliderMin: 'Min',
    sliderMax: 'Max',
    sliderStep: 'Krok',
    evalError: 'Výraz se nepodařilo vyhodnotit',
  },
  style: {
    color: 'Barva',
    lineStyle: 'Styl čáry',
    solid: 'Plná',
    dashed: 'Čárkovaná',
    dotted: 'Tečkovaná',
    thickness: 'Tloušťka',
    pointSize: 'Velikost bodu',
    showLabel: 'Zobrazit popisek',
    labelCaption: 'Popisek',
    labelPlaceholder: 'Vlastní popisek…',
    lockObject: 'Zamknout objekt',
  },
  settings: {
    title: 'Nastavení grafu',
    grid: 'Mřížka',
    axes: 'Osy',
    xAxis: 'Osa x',
    yAxis: 'Osa y',
    resetView: 'Obnovit pohled',
    fitObjects: 'Přizpůsobit objektům',
    zoomIn: 'Přiblížit',
    zoomOut: 'Oddálit',
    exportGgb: 'Exportovat .ggb',
    exportPng: 'Exportovat PNG',
    importFile: 'Importovat .ggb / .ggt',
    dropFileHint: 'Přetáhněte soubor .ggb nebo nástroj .ggt',
    importUnsupported: 'Nepodporovaný formát. Použijte .ggb, .ggt nebo .xml.',
    importFailed: 'Soubor se nepodařilo importovat',
    dismiss: 'Zavřít',
  },
  tools: {
    groups: {
      basic: 'Základní',
      lines: 'Přímky',
      construct: 'Konstrukce',
      circles: 'Kružnice a mnohoúhelníky',
      measure: 'Měření a zobrazení',
      custom: 'Vlastní nástroje',
    },
    move: {
      label: 'Přesun',
      hint: 'Přetahujte body, posuvníky nebo posouvejte plátno',
    },
    point: {
      label: 'Bod',
      hint: 'Kliknutím na plátno nebo křivku umístíte bod',
    },
    intersect: {
      label: 'Průsečík',
      hint: 'Vyberte dva objekty nebo klikněte na jejich průsečík',
    },
    midpoint: {
      label: 'Střed',
      hint: 'Vyberte dva body nebo úsečku',
    },
    delete: {
      label: 'Smazat',
      hint: 'Kliknutím na objekt jej smažete',
    },
    segment: {
      label: 'Úsečka',
      hint: 'Vyberte dva krajní body',
    },
    line: {
      label: 'Přímka',
      hint: 'Vyberte dva body',
    },
    ray: {
      label: 'Polopřímka',
      hint: 'Vyberte počáteční bod a poté bod určující směr',
    },
    vector: {
      label: 'Vektor',
      hint: 'Vyberte počáteční bod a poté koncový bod',
    },
    perpendicular: {
      label: 'Kolmice',
      hint: 'Vyberte bod a přímku, ke které má být kolmá',
    },
    parallel: {
      label: 'Rovnoběžka',
      hint: 'Vyberte bod a přímku, se kterou má být rovnoběžná',
    },
    bisector: {
      label: 'Osa úsečky',
      hint: 'Vyberte dva body nebo úsečku',
    },
    angleBisector: {
      label: 'Osa úhlu',
      hint: 'Vyberte tři body nebo dvě přímky',
    },
    circle2: {
      label: 'Kružnice',
      hint: 'Vyberte střed a poté bod na kružnici',
    },
    compass: {
      label: 'Kružítko',
      hint: 'Vyberte úsečku nebo dva body pro poloměr a poté střed',
    },
    polygon: {
      label: 'Mnohoúhelník',
      hint: 'Vyberte vrcholy a nakonec znovu klikněte na první vrchol',
    },
    angle: {
      label: 'Úhel',
      hint: 'Vyberte tři body nebo dvě přímky',
    },
    distance: {
      label: 'Vzdálenost',
      hint: 'Vyberte dva body nebo úsečku',
    },
    area: {
      label: 'Obsah',
      hint: 'Vyberte mnohoúhelník nebo kružnici',
    },
    reflect: {
      label: 'Osová souměrnost',
      hint: 'Vyberte objekt k zobrazení a poté osu souměrnosti',
    },
    extremum: {
      label: 'Extrémy',
      hint: 'Kliknutím na funkci vyznačíte lokální minima a maxima',
    },
    roots: {
      label: 'Kořeny',
      hint: 'Kliknutím na funkci najdete průsečíky s osou x',
    },
    tangent: {
      label: 'Tečna',
      hint: 'Vyberte bod a kružnici nebo funkci',
    },
    circle3: {
      label: 'Kružnice (3 body)',
      hint: 'Vyberte tři body na kružnici',
    },
    regularPolygon: {
      label: 'Pravidelný mnohoúhelník',
      hint: 'Vyberte dva body a zadejte počet vrcholů',
    },
    slope: {
      label: 'Směrnice',
      hint: 'Vyberte přímku nebo úsečku pro zobrazení směrnice',
    },
    reflectPoint: {
      label: 'Středová souměrnost',
      hint: 'Vyberte objekt a poté střed souměrnosti',
    },
    translateVector: {
      label: 'Posunutí vektorem',
      hint: 'Vyberte objekt a poté vektor posunutí',
    },
  },
  presets: {
    quadratic: {
      title: 'Kvadratická funkce',
      subtitle: 'Interaktivní parabola s vrcholem a posuvníky',
    },
    circumcircle: {
      title: 'Kružnice opsaná trojúhelníku',
      subtitle: 'Pohyblivé vrcholy A, B, C s živým středem',
    },
    unitCircle: {
      title: 'Jednotková kružnice a sinus',
      subtitle: 'Animovaný posuvník úhlu s projekcí cos a sin',
    },
    blank: {
      title: 'Prázdný graf',
      subtitle: 'Začněte s prázdnou souřadnicovou rovinou',
    },
  },
}

export default cs
