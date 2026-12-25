const test = require('tap').test;

global.window = {};
global.document = {createElement: () => ({getContext: () => ({})})};
const RenderWebGL = require('../../src/RenderWebGL');
const Rectangle = require('../../src/Rectangle');

const makeRenderer = size => {
    const reads = {count: 0};
    const canvas = Object.create(global.Element ? global.Element.prototype : Object.prototype, {
        clientWidth: {get: () => {
            reads.count++;
            return size.width;
        }},
        clientHeight: {get: () => size.height},
        ownerDocument: {value: global.document, writable: true},
        width: {value: 480},
        height: {value: 360}
    });
    const renderer = Object.create(RenderWebGL.prototype);
    Object.assign(renderer, {
        _gl: {canvas},
        _nativeSize: [480, 360],
        _xLeft: -240,
        _yTop: 180,
        _clientSize: null,
        _clientSizeObserver: null
    });
    renderer._observeClientSize();
    return {renderer, reads};
};

const corners = bounds => [bounds.left, bounds.right, bounds.bottom, bounds.top];

test('the canvas size is read every time when resizes cannot be observed', t => {
    const size = {width: 480, height: 360};
    const {renderer, reads} = makeRenderer(size);
    t.same(corners(renderer.clientSpaceToScratchBounds(240, 180)), [0, 0, 0, 0]);
    size.width = 960;
    size.height = 720;
    t.same(corners(renderer.clientSpaceToScratchBounds(240, 180)), [-120, -120, 90, 90]);
    t.equal(reads.count, 2);
    t.end();
});

test('the canvas size is remembered until the canvas is resized', t => {
    let resized = null;
    global.Element = class {};
    global.ResizeObserver = class {
        constructor (callback) {
            resized = callback;
        }
        observe () {}
    };
    const size = {width: 0, height: 0};
    const {renderer, reads} = makeRenderer(size);
    renderer.clientSpaceToScratchBounds(240, 180);
    renderer.clientSpaceToScratchBounds(240, 180);
    t.equal(reads.count, 2, 'a canvas that is not on the page yet is not remembered');

    size.width = 480;
    size.height = 360;
    t.same(corners(renderer.clientSpaceToScratchBounds(240, 180)), [0, 0, 0, 0]);
    renderer.clientSpaceToScratchBounds(10, 20);
    t.equal(reads.count, 3);

    size.width = 960;
    size.height = 720;
    resized();
    t.same(corners(renderer.clientSpaceToScratchBounds(240, 180)), [-120, -120, 90, 90]);
    t.equal(reads.count, 4);

    renderer._nativeSize = [960, 720];
    renderer._xLeft = -480;
    renderer._yTop = 360;
    t.same(corners(renderer.clientSpaceToScratchBounds(240, 180)), [-240, -240, 180, 180]);

    renderer.resize(480, 360);
    renderer.clientSpaceToScratchBounds(240, 180);
    t.equal(reads.count, 5, 'resizing the stage forgets the size at once');

    renderer._gl.canvas.ownerDocument = {};
    renderer.clientSpaceToScratchBounds(240, 180);
    renderer.clientSpaceToScratchBounds(240, 180);
    t.equal(reads.count, 7, 'a canvas moved to another window is not remembered');
    delete global.Element;
    delete global.ResizeObserver;
    t.end();
});

test('clientSpaceToScratchBounds returns a new rectangle every time', t => {
    const {renderer} = makeRenderer({width: 480, height: 360});
    const first = renderer.clientSpaceToScratchBounds(0, 0);
    const second = renderer.clientSpaceToScratchBounds(480, 360, 3, 3);
    t.ok(first instanceof Rectangle);
    t.same(corners(first), [-240, -240, 180, 180]);
    t.same(corners(second), [239, 241, -181, -179]);
    t.end();
});
