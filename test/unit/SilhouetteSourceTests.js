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

const makeSkin = loaded => {
    const skin = Object.create(SVGSkin.prototype);
    skin._silhouette = new Silhouette();
    skin._canvas = {name: 'canvas', width: 4, height: 6};
    skin._silhouette.update(skin._canvas);
    skin._svgImage = {name: 'svg'};
    skin._svgImageLoaded = loaded;
    skin._largestMIPScale = 2;
    skin.getTexture = () => null;
    calls.length = 0;
    return skin;
};

test('a vector silhouette is drawn from its image at the scale of its canvas', t => {
    const skin = makeSkin(true);
    skin.updateSilhouette();
    t.same(calls, [['clear'], ['transform', 2], ['draw', 'svg']]);
    t.equal(skin._silhouette._colorData.length, 4 * 6 * 4);
    skin.updateSilhouette();
    t.equal(calls.length, 3, 'only once');
    t.end();
});

test('a vector silhouette keeps the old picture while a new image is loading', t => {
    const skin = makeSkin(false);
    skin.updateSilhouette();
    t.same(calls, [['clear'], ['draw', 'canvas']]);
    t.end();
});

test('a vector skin given another picture reads that picture', t => {
    const skin = makeSkin(true);
    skin._silhouette.update({name: 'other', width: 2, height: 2});
    skin.updateSilhouette();
    t.same(calls, [['clear'], ['draw', 'other']]);
    t.end();
});
