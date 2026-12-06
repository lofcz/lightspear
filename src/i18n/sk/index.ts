import type { Translation } from '../i18n-types'

const sk: Translation = {
  app: {
    untitledGraph: 'Nepomenovaný graf',
    examples: 'Ukážky',
    loadingEngine: 'Načítava sa matematické jadro…',
    engineErrorTitle: 'Nepodarilo sa spustiť matematické jadro',
    language: 'Jazyk',
  },
  sidebar: {
    addExpression: 'Pridať výraz',
    undo: 'Späť',
    redo: 'Znova',
    editList: 'Upraviť zoznam',
    doneEditing: 'Hotovo',
    hideList: 'Skryť zoznam výrazov',
    showList: 'Zobraziť zoznam výrazov',
    expressionPlaceholder: 'Zadajte výraz, napr. f(x) = sin(x)',
    showKeypad: 'Zobraziť klávesnicu',
    hideKeypad: 'Skryť klávesnicu',
    deleteObject: 'Odstrániť',
    deleteAll: 'Odstrániť všetko',
    hideObject: 'Skryť',
    showObject: 'Zobraziť',
    styleOptions: 'Možnosti štýlu',
    playSlider: 'Spustiť animáciu',
    pauseSlider: 'Pozastaviť animáciu',
    sliderMin: 'Min',
    sliderMax: 'Max',
    sliderStep: 'Krok',
    evalError: 'Výraz sa nepodarilo vyhodnotiť',
  },
  style: {
    color: 'Farba',
    lineStyle: 'Štýl čiary',
    solid: 'Plná',
    dashed: 'Čiarkovaná',
    dotted: 'Bodkovaná',
    thickness: 'Hrúbka',
    pointSize: 'Veľkosť bodu',
    showLabel: 'Zobraziť popisok',
    labelCaption: 'Popisok',
    labelPlaceholder: 'Vlastný popisok…',
    lockObject: 'Zamknúť objekt',
  },
  settings: {
    title: 'Nastavenia grafu',
    grid: 'Mriežka',
    axes: 'Osi',
    xAxis: 'Os x',
    yAxis: 'Os y',
    resetView: 'Obnoviť zobrazenie',
    fitObjects: 'Prispôsobiť objektom',
    zoomIn: 'Priblížiť',
    zoomOut: 'Oddialiť',
    exportGgb: 'Exportovať .ggb',
    exportPng: 'Exportovať PNG',
    importFile: 'Importovať .ggb / .ggt',
    dropFileHint: 'Presuňte súbor .ggb alebo nástroj .ggt',
    importUnsupported: 'Nepodporovaný formát. Použite .ggb, .ggt alebo .xml.',
    importFailed: 'Súbor sa nepodarilo importovať',
    dismiss: 'Zavrieť',
  },
  tools: {
    groups: {
      basic: 'Základné',
      lines: 'Priamky',
      construct: 'Konštrukcie',
      circles: 'Kružnice a mnohouholníky',
      measure: 'Meranie a zobrazenia',
      custom: 'Vlastné nástroje',
    },
    move: {
      label: 'Presun',
      hint: 'Ťahajte body, posuvníky alebo posúvajte plátno',
    },
    point: {
      label: 'Bod',
      hint: 'Kliknutím na plátno alebo krivku umiestnite bod',
    },
    intersect: {
      label: 'Priesečník',
      hint: 'Vyberte dva objekty alebo kliknite na ich priesečník',
    },
    midpoint: {
      label: 'Stred',
      hint: 'Vyberte dva body alebo úsečku',
    },
    delete: {
      label: 'Odstrániť',
      hint: 'Kliknutím na objekt ho odstránite',
    },
    segment: {
      label: 'Úsečka',
      hint: 'Vyberte dva krajné body',
    },
    line: {
      label: 'Priamka',
      hint: 'Vyberte dva body',
    },
    ray: {
      label: 'Polpriamka',
      hint: 'Vyberte počiatočný bod a potom bod určujúci smer',
    },
    vector: {
      label: 'Vektor',
      hint: 'Vyberte počiatočný bod a potom koncový bod',
    },
    perpendicular: {
      label: 'Kolmica',
      hint: 'Vyberte bod a priamku, ku ktorej má byť kolmá',
    },
    parallel: {
      label: 'Rovnobežka',
      hint: 'Vyberte bod a priamku, s ktorou má byť rovnobežná',
    },
    bisector: {
      label: 'Os úsečky',
      hint: 'Vyberte dva body alebo úsečku',
    },
    angleBisector: {
      label: 'Os uhla',
      hint: 'Vyberte tri body alebo dve priamky',
    },
    circle2: {
      label: 'Kružnica',
      hint: 'Vyberte stred a potom bod na kružnici',
    },
    compass: {
      label: 'Kružidlo',
      hint: 'Vyberte úsečku alebo dva body pre polomer a potom stred',
    },
    polygon: {
      label: 'Mnohouholník',
      hint: 'Vyberte vrcholy a nakoniec znova kliknite na prvý vrchol',
    },
    angle: {
      label: 'Uhol',
      hint: 'Vyberte tri body alebo dve priamky',
    },
    distance: {
      label: 'Vzdialenosť',
      hint: 'Vyberte dva body alebo úsečku',
    },
    area: {
      label: 'Obsah',
      hint: 'Vyberte mnohouholník alebo kružnicu',
    },
    reflect: {
      label: 'Osová súmernosť',
      hint: 'Vyberte objekt na zobrazenie a potom os súmernosti',
    },
    extremum: {
      label: 'Extrémy',
      hint: 'Kliknutím na funkciu vyznačíte lokálne minimá a maximá',
    },
    roots: {
      label: 'Korene',
      hint: 'Kliknutím na funkciu nájdete priesečníky s osou x',
    },
    tangent: {
      label: 'Dotyčnica',
      hint: 'Vyberte bod a kružnicu alebo funkciu',
    },
    circle3: {
      label: 'Kružnica (3 body)',
      hint: 'Vyberte tri body na kružnici',
    },
    regularPolygon: {
      label: 'Pravidelný mnohouholník',
      hint: 'Vyberte dva body a zadajte počet vrcholov',
    },
    slope: {
      label: 'Smernica',
      hint: 'Vyberte priamku alebo úsečku na zobrazenie smernice',
    },
    reflectPoint: {
      label: 'Stredová súmernosť',
      hint: 'Vyberte objekt a potom stred súmernosti',
    },
    translateVector: {
      label: 'Posunutie vektorom',
      hint: 'Vyberte objekt a potom vektor posunutia',
    },
  },
  presets: {
    quadratic: {
      title: 'Kvadratická funkcia',
      subtitle: 'Interaktívna parabola s vrcholom a posuvníkmi',
    },
    circumcircle: {
      title: 'Kružnica opísaná trojuholníku',
      subtitle: 'Pohyblivé vrcholy A, B, C so živým stredom',
    },
    unitCircle: {
      title: 'Jednotková kružnica a sínus',
      subtitle: 'Animovaný posuvník uhla s projekciou cos a sin',
    },
    blank: {
      title: 'Prázdny graf',
      subtitle: 'Začnite s prázdnou súradnicovou rovinou',
    },
  },
}

export default sk
