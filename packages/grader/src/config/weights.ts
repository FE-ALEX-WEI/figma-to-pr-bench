export const GRADER_WEIGHTS = {
  dimensions: {
    d1: 0.30,
    d2: 0.30,
    d3: 0.20,
    d4: 0.20,
  },
  d1Breakdown: {
    componentReuse: 0.45,
    tokenCompliance: 0.35,
    layoutHygiene: 0.20,
  },
  d2: {
    importance: {
      text: 1.5,
      icon_or_media: 1.2,
      surface: 1.0,
    },
    maxMatchCost: 0.65,
    positionBlend: {
      abs: 0.30,
      local: 0.70,
    },
    iconCollapseMaxPx: 128,
    surfaceMinDeltaE: 2.0,
    tolerances: {
      text: {
        fontSize: { weight: 0.22, tol: 1, maxErr: 6 },
        fontWeight: { weight: 0.14, tol: 100, maxErr: 300 },
        color: { weight: 0.24, tol: 2.0, maxErr: 25.0 },
        lineHeight: { weight: 0.10, tol: 3, maxErr: 14 },
        position: { weight: 0.20, tol: 2, maxErr: 24 },
        textExact: { weight: 0.10, tol: 0, maxErr: 0.5 },
      },
      surface: {
        size: { weight: 0.30, tol: 2, maxErrBase: 24, maxErrRatio: 0.20 },
        position: { weight: 0.20, tol: 2, maxErr: 24 },
        bgColor: { weight: 0.25, tol: 2.0, maxErr: 25.0 },
        borderRadius: { weight: 0.15, tol: 1, maxErr: 12 },
        border: { weight: 0.10, widthTol: 0.5, widthMaxErr: 3, colorTol: 2.0, colorMaxErr: 25.0 },
      },
      icon_or_media: {
        size: { weight: 0.50, tol: 2, maxErrBase: 16, maxErrRatio: 0.25 },
        position: { weight: 0.50, tol: 2, maxErr: 24 },
      },
    },
  },
  d3: {
    normSsim: 0.70,
    pixelDiff: 0.30,
    pixelmatchThreshold: 0.15,
    pixelDiffZeroRatio: 0.35,
  },
  d4: {
    viewportSafety: 0.40,
    dynamicStress: 0.35,
    darkMode: 0.25,
    viewports: [1440, 768, 390] as const,
    textCollisionOverlapThreshold: 0.15,
    wcagContrast: {
      normalTextMin: 4.5,
      largeTextMin: 3.0,
    },
  },
  mergeReady: {
    d1: 80,
    d2: 80,
    d3: 75,
    d4: 80,
  },
} as const;
