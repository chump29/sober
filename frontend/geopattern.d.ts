declare module "@fnet/geopattern" {
  type GeneratorType =
    | "octogons"
    | "overlappingCircles"
    | "plusSigns"
    | "xes"
    | "sineWaves"
    | "hexagons"
    | "overlappingRings"
    | "plaid"
    | "triangles"
    | "squares"
    | "concentricCircles"
    | "diamonds"
    | "tessellation"
    | "nestedSquares"
    | "mosaicSquares"
    | "chevrons"

  interface PatternOptions {
    baseColor?: string
    color?: string
    generator?: GeneratorType
  }

  interface Pattern {
    color: string
    toBase64: () => string
    toDataUri: () => string
    toDataUrl: () => string
    toString: () => string
    toSvg: () => string
  }

  const GeoPattern: {
    generate: (string?: string, options?: PatternOptions) => Pattern
  }

  export { type GeneratorType, type Pattern, type PatternOptions }
  export default GeoPattern
}
