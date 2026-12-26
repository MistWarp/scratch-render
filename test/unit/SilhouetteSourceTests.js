const test = require('tap').test;

global.window = {};
const calls = [];
const context = {
    clearRect: () => calls.push(['clear']),
    setTransform: (...args) => calls.push(['transform', args[0]]),
    drawImage: image => calls.push(['draw', image.name]),
    getImageData: (x, y, width, height) => ({data: new Uint8ClampedArray(width * height * 4)})
};
global.document = {createElement: () => ({getContext: () => context})};
global.ImageData = class {};
const Silhouette = require('../../src/Silhouette');
const SVGSkin = require('../../src/SVGSkin');
const RasterCanvas = require('../../src/RasterCanvas');
const SkinResidency = require('../../src/SkinResidency');

const makeSkin = () => {
    const skin = Object.create(SVGSkin.prototype);
    skin.residentPixelBytes = 0;
    skin._renderer = {residency: new SkinResidency(), vectorCanvas: new RasterCanvas({reuse: false})};
    skin._silhouette = new Silhouette();
    skin._silhouette.release(4, 6);
    skin._size = [2, 3];
    skin._svgImage = {name: 'svg', naturalWidth: 2, naturalHeight: 3};
    skin._svgImageLoaded = true;
    skin._largestMIPScale = 2;
    skin.getTexture = () => null;
    calls.length = 0;
    return skin;
};

test('a vector silhouette is drawn from its image at the scale of its largest texture', t => {
    const skin = makeSkin();
    skin.updateSilhouette();
    t.same(calls, [['clear'], ['transform', 2], ['draw', 'svg']]);
    t.equal(skin._silhouette._colorData.length, 4 * 6 * 4);
    skin.updateSilhouette();
    t.equal(calls.length, 3, 'only once');
    t.end();
});

test('a vector silhouette keeps the old picture while a new image is loading', t => {
    const skin = makeSkin();
    skin._keepSilhouetteWhileLoading();
    t.same(calls, [['transform', 2], ['draw', 'svg']]);
    skin._svgImageLoaded = false;
    skin._svgImage.naturalWidth = 0;
    skin.updateSilhouette();
    t.equal(skin._silhouette._colorData.length, 4 * 6 * 4);
    t.end();
});

test('a vector skin given another picture reads that picture', t => {
    const skin = makeSkin();
    skin._silhouette.update({name: 'other', width: 2, height: 2});
    skin.updateSilhouette();
    t.same(calls, [['clear'], ['draw', 'other']]);
    t.end();
});
