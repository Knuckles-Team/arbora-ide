/** jsdom has no layout, media queries or canvas. The terminal emulator needs a few of them; these stand in for the browser in tests only. */
if (typeof window.matchMedia !== 'function') {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

const context2d = {
  fillStyle: '#000000',
  fillRect() {},
  clearRect() {},
  getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, 255]) }),
  measureText: () => ({ width: 8 }),
  createLinearGradient: () => ({ addColorStop() {} }),
  scale() {},
  save() {},
  restore() {},
}
HTMLCanvasElement.prototype.getContext = (() => context2d) as unknown as typeof HTMLCanvasElement.prototype.getContext

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

// jsdom has no text layout: the editor measures ranges, so give them empty geometry.
const emptyRect = { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, toJSON: () => ({}) }
Range.prototype.getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} }) as unknown as DOMRectList
Range.prototype.getBoundingClientRect = () => emptyRect as DOMRect
