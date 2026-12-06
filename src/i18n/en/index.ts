import type { BaseTranslation } from '../i18n-types'

const en: BaseTranslation = {
  app: {
    untitledGraph: 'Untitled Graph',
    examples: 'Examples',
    loadingEngine: 'Loading math engine…',
    engineErrorTitle: 'Engine failed to boot',
    language: 'Language',
  },
  sidebar: {
    addExpression: 'Add expression',
    undo: 'Undo',
    redo: 'Redo',
    editList: 'Edit list',
    doneEditing: 'Done',
    hideList: 'Hide expression list',
    showList: 'Show expression list',
    expressionPlaceholder: 'Enter an expression, e.g. f(x) = sin(x)',
    showKeypad: 'Show keypad',
    hideKeypad: 'Hide keypad',
    deleteObject: 'Delete',
    deleteAll: 'Delete all',
    hideObject: 'Hide',
    showObject: 'Show',
    styleOptions: 'Style options',
    playSlider: 'Play animation',
    pauseSlider: 'Pause animation',
    sliderMin: 'Min',
    sliderMax: 'Max',
    sliderStep: 'Step',
    evalError: 'Could not evaluate expression',
  },
  style: {
    color: 'Color',
    lineStyle: 'Line style',
    solid: 'Solid',
    dashed: 'Dashed',
    dotted: 'Dotted',
    thickness: 'Thickness',
    pointSize: 'Point size',
    showLabel: 'Show label',
    labelCaption: 'Label',
    labelPlaceholder: 'Custom label…',
    lockObject: 'Lock object',
  },
  settings: {
    title: 'Graph Settings',
    grid: 'Grid',
    axes: 'Axes',
    xAxis: 'X-Axis',
    yAxis: 'Y-Axis',
    resetView: 'Reset view',
    fitObjects: 'Fit to objects',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    exportGgb: 'Export .ggb',
    exportPng: 'Export PNG',
    importFile: 'Import .ggb / .ggt',
    dropFileHint: 'Drop a .ggb construction or .ggt custom tool',
    importUnsupported: 'Unsupported file type. Use .ggb, .ggt, or .xml.',
    importFailed: 'Could not import file',
    dismiss: 'Dismiss',
  },
  tools: {
    groups: {
      basic: 'Basic',
      lines: 'Lines',
      construct: 'Construct',
      circles: 'Circles & Polygons',
      measure: 'Measure & Transform',
      custom: 'Custom tools',
    },
    move: {
      label: 'Move',
      hint: 'Drag points, sliders, or pan canvas',
    },
    point: {
      label: 'Point',
      hint: 'Click on canvas or curve to place a point',
    },
    intersect: {
      label: 'Intersect',
      hint: 'Select two objects or click their intersection',
    },
    midpoint: {
      label: 'Midpoint',
      hint: 'Select two points or a segment',
    },
    delete: {
      label: 'Delete',
      hint: 'Click an object to delete it',
    },
    segment: {
      label: 'Segment',
      hint: 'Select two endpoints',
    },
    line: {
      label: 'Line',
      hint: 'Select two points',
    },
    ray: {
      label: 'Ray',
      hint: 'Select starting point, then direction point',
    },
    vector: {
      label: 'Vector',
      hint: 'Select start point, then end point',
    },
    perpendicular: {
      label: 'Perpendicular',
      hint: 'Select a point and a perpendicular line',
    },
    parallel: {
      label: 'Parallel',
      hint: 'Select a point and a parallel line',
    },
    bisector: {
      label: 'Perp. Bisector',
      hint: 'Select two points or a segment',
    },
    angleBisector: {
      label: 'Angle Bisector',
      hint: 'Select three points or two lines',
    },
    circle2: {
      label: 'Circle',
      hint: 'Select center, then a point on circle',
    },
    compass: {
      label: 'Compass',
      hint: 'Select segment or two points for radius, then center',
    },
    polygon: {
      label: 'Polygon',
      hint: 'Select vertices, then click the first vertex again',
    },
    angle: {
      label: 'Angle',
      hint: 'Select three points or two lines',
    },
    distance: {
      label: 'Distance',
      hint: 'Select two points or a segment',
    },
    area: {
      label: 'Area',
      hint: 'Select a polygon or circle',
    },
    reflect: {
      label: 'Reflect',
      hint: 'Select object to reflect, then mirror line',
    },
    extremum: {
      label: 'Extremum',
      hint: 'Click a function to mark its local minima and maxima',
    },
    roots: {
      label: 'Roots',
      hint: 'Click a function to find its x-intercepts',
    },
    tangent: {
      label: 'Tangent',
      hint: 'Select a point and a circle or function',
    },
    circle3: {
      label: 'Circle (3 pts)',
      hint: 'Select three points on the circle',
    },
    regularPolygon: {
      label: 'Regular Polygon',
      hint: 'Select two points, then enter vertex count',
    },
    slope: {
      label: 'Slope',
      hint: 'Select a line or segment to measure its slope',
    },
    reflectPoint: {
      label: 'Reflect (Point)',
      hint: 'Select an object, then the center point',
    },
    translateVector: {
      label: 'Translate',
      hint: 'Select an object, then a translation vector',
    },
  },
  presets: {
    quadratic: {
      title: 'Quadratic Explorer',
      subtitle: 'Interactive parabola with vertex & sliders',
    },
    circumcircle: {
      title: 'Triangle Circumcircle',
      subtitle: 'Draggable vertices A, B, C with live circumcenter',
    },
    unitCircle: {
      title: 'Unit Circle & Sine',
      subtitle: 'Animated angle slider driving cos/sin projection',
    },
    blank: {
      title: 'Blank Graph',
      subtitle: 'Start with an empty coordinate plane',
    },
  },
}

export default en
