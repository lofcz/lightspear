import type { Translation } from '../i18n-types'

const pl: Translation = {
  app: {
    untitledGraph: 'Wykres bez nazwy',
    examples: 'Przykłady',
    loadingEngine: 'Ładowanie silnika matematycznego…',
    engineErrorTitle: 'Nie udało się uruchomić silnika matematycznego',
    language: 'Język',
  },
  sidebar: {
    addExpression: 'Dodaj wyrażenie',
    undo: 'Cofnij',
    redo: 'Ponów',
    editList: 'Edytuj listę',
    doneEditing: 'Gotowe',
    hideList: 'Ukryj listę wyrażeń',
    showList: 'Pokaż listę wyrażeń',
    expressionPlaceholder: 'Wpisz wyrażenie, np. f(x) = sin(x)',
    showKeypad: 'Pokaż klawiaturę',
    hideKeypad: 'Ukryj klawiaturę',
    deleteObject: 'Usuń',
    deleteAll: 'Usuń wszystko',
    hideObject: 'Ukryj',
    showObject: 'Pokaż',
    styleOptions: 'Opcje stylu',
    playSlider: 'Odtwórz animację',
    pauseSlider: 'Wstrzymaj animację',
    sliderMin: 'Min',
    sliderMax: 'Maks',
    sliderStep: 'Krok',
    evalError: 'Nie udało się obliczyć wyrażenia',
  },
  style: {
    color: 'Kolor',
    lineStyle: 'Styl linii',
    solid: 'Ciągła',
    dashed: 'Przerywana',
    dotted: 'Kropkowana',
    thickness: 'Grubość',
    pointSize: 'Rozmiar punktu',
    showLabel: 'Pokaż etykietę',
    labelCaption: 'Etykieta',
    labelPlaceholder: 'Własna etykieta…',
  },
  settings: {
    title: 'Ustawienia wykresu',
    grid: 'Siatka',
    axes: 'Osie',
    xAxis: 'Oś X',
    yAxis: 'Oś Y',
    resetView: 'Resetuj widok',
    zoomIn: 'Powiększ',
    zoomOut: 'Pomniejsz',
    exportGgb: 'Eksportuj .ggb',
    exportPng: 'Eksportuj PNG',
  },
  tools: {
    groups: {
      basic: 'Podstawowe',
      lines: 'Proste',
      construct: 'Konstrukcje',
      circles: 'Okręgi i wielokąty',
      measure: 'Pomiar i przekształcenia',
    },
    move: {
      label: 'Przesuń',
      hint: 'Przeciągaj punkty, suwaki lub przesuwaj płótno',
    },
    point: {
      label: 'Punkt',
      hint: 'Kliknij na płótno lub krzywą, aby umieścić punkt',
    },
    intersect: {
      label: 'Punkt przecięcia',
      hint: 'Wybierz dwa obiekty lub kliknij ich przecięcie',
    },
    midpoint: {
      label: 'Środek',
      hint: 'Wybierz dwa punkty lub odcinek',
    },
    delete: {
      label: 'Usuń',
      hint: 'Kliknij obiekt, aby go usunąć',
    },
    segment: {
      label: 'Odcinek',
      hint: 'Wybierz dwa punkty końcowe',
    },
    line: {
      label: 'Prosta',
      hint: 'Wybierz dwa punkty',
    },
    ray: {
      label: 'Półprosta',
      hint: 'Wybierz punkt początkowy, a następnie punkt wyznaczający kierunek',
    },
    vector: {
      label: 'Wektor',
      hint: 'Wybierz punkt początkowy, a następnie końcowy',
    },
    perpendicular: {
      label: 'Prosta prostopadła',
      hint: 'Wybierz punkt i prostą prostopadłą',
    },
    parallel: {
      label: 'Prosta równoległa',
      hint: 'Wybierz punkt i prostą równoległą',
    },
    bisector: {
      label: 'Symetralna odcinka',
      hint: 'Wybierz dwa punkty lub odcinek',
    },
    angleBisector: {
      label: 'Dwusieczna kąta',
      hint: 'Wybierz trzy punkty lub dwie proste',
    },
    circle2: {
      label: 'Okrąg',
      hint: 'Wybierz środek, a następnie punkt na okręgu',
    },
    compass: {
      label: 'Cyrkiel',
      hint: 'Wybierz odcinek lub dwa punkty jako promień, a następnie środek',
    },
    polygon: {
      label: 'Wielokąt',
      hint: 'Wybierz wierzchołki, a następnie ponownie kliknij pierwszy wierzchołek',
    },
    angle: {
      label: 'Kąt',
      hint: 'Wybierz trzy punkty lub dwie proste',
    },
    distance: {
      label: 'Odległość',
      hint: 'Wybierz dwa punkty lub odcinek',
    },
    area: {
      label: 'Pole',
      hint: 'Wybierz wielokąt lub okrąg',
    },
    reflect: {
      label: 'Symetria osiowa',
      hint: 'Wybierz obiekt do odbicia, a następnie oś symetrii',
    },
  },
  presets: {
    quadratic: {
      title: 'Funkcja kwadratowa',
      subtitle: 'Interaktywna parabola z wierzchołkiem i suwakami',
    },
    circumcircle: {
      title: 'Okrąg opisany na trójkącie',
      subtitle: 'Ruchome wierzchołki A, B, C i środek okręgu na żywo',
    },
    unitCircle: {
      title: 'Okrąg jednostkowy i sinus',
      subtitle: 'Animowany suwak kąta z rzutami cos i sin',
    },
    blank: {
      title: 'Pusty wykres',
      subtitle: 'Zacznij od pustego układu współrzędnych',
    },
  },
}

export default pl
