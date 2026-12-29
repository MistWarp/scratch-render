const test = require('tap').test;

const images = [];
global.window = {};
global.document = {
    createElement: tag => {
        if (tag !== 'img') return {getContext: () => ({})};
        const image = {};
        images.push(image);
        return image;
    }
};
let frames = [];
global.requestAnimationFrame = callback => frames.push(callback);
const runFrame = () => {
    const callbacks = frames;
    frames = [];
    callbacks.forEach(callback => callback());
};

const svgRenderer = require('@turbowarp/scratch-svg-renderer');
const offsetSvg = '<svg viewBox="1800 -1200 20 10"/>';
svgRenderer.loadSvgString = source => ({
    viewBox: {
        baseVal: source === offsetSvg ?
            {x: 1800, y: -1200, width: 20, height: 10} :
            {x: 0, y: 0, width: 20, height: 10}
    }
});
svgRenderer.serializeSvgToString = () => '<svg/>';
const RenderWebGL = require('../../src/RenderWebGL');
const SkinQueue = require('../../src/SkinQueue');

const settle = () => new Promise(resolve => setImmediate(resolve));

const setup = () => {
    images.length = 0;
    frames = [];
    const renderer = Object.create(RenderWebGL.prototype);
    renderer._allSkins = {};
    renderer._allDrawables = [];
    renderer._nextSkinId = 1;
    renderer._gl = {deleteTexture: () => {}};
    renderer.maxTextureDimension = 2048;
    renderer.skinQueue = new SkinQueue();
    return renderer;
};
const started = () => images.filter(image => image.src).length;

test('a skin made for now loads at once and is never waiting', t => {
    const renderer = setup();
    renderer.createSVGSkin('<svg/>', [1, 1]);
    t.equal(started(), 1);
    t.equal(renderer.waitingSkinCount, 0);
    t.end();
});

test('a new SVG reports its center in viewBox coordinates before it loads', t => {
    const renderer = setup();
    const id = renderer.createSVGSkinForLater(offsetSvg);
    const skin = renderer._allSkins[id];
    t.same(renderer.getSkinRotationCenter(id), [1810, -1195]);
    runFrame();
    images[0].onload();
    t.same(Array.from(skin.rotationCenter).slice(0, 2), [10, 5]);

    renderer.updateSVGSkin(id, '<svg/>');
    t.same(renderer.getSkinRotationCenter(id), [10, 5]);
    t.end();
});

test('an explicit SVG rotation center is still relative to the viewBox origin on stage', t => {
    const renderer = setup();
    const id = renderer.createSVGSkin(offsetSvg, [1803, -1193]);
    images[0].onload();
    t.same(Array.from(renderer._allSkins[id].rotationCenter).slice(0, 2), [3, 7]);
    t.end();
});

test('skins made for later know their size and load one per frame', async t => {
    const renderer = setup();
    const ids = [0, 1, 2].map(() => renderer.createSVGSkinForLater('<svg/>', [1, 1]));
    t.same(renderer.getSkinSize(ids[2]), [20, 10]);
    t.equal(started(), 0);
    t.equal(renderer.waitingSkinCount, 3);

    runFrame();
    t.equal(started(), 1);
    runFrame();
    t.equal(started(), 1, 'the next one waits for the last');
    images[0].onload();
    await settle();
    t.equal(started(), 1, 'and for the next frame');
    runFrame();
    t.equal(started(), 2);
    images[1].onerror();
    await settle();
    runFrame();
    images[2].onload();
    t.equal(renderer.waitingSkinCount, 0);
    t.end();
});

test('a waiting skin loads as soon as something draws it', t => {
    const renderer = setup();
    const ids = [0, 1, 2].map(() => renderer.createSVGSkinForLater('<svg/>', [1, 1]));
    const skin = renderer._allSkins[ids[2]];
    skin._emptyImageTexture = {};
    skin.getTexture([100, 100]);
    skin.getTexture([100, 100]);
    t.ok(images[2].src);
    t.equal(started(), 1);
    t.equal(renderer.waitingSkinCount, 3);
    images[2].onload();
    t.equal(renderer.waitingSkinCount, 2);
    t.end();
});

test('full speed loads many at once without waiting for frames', async t => {
    const renderer = setup();
    for (let i = 0; i < 20; i++) renderer.createSVGSkinForLater('<svg/>', [1, 1]);
    renderer.loadWaitingSkins();
    t.equal(started(), 8);
    for (let i = 0; i < 20; i++) {
        images[i].onload();
        await settle();
    }
    t.equal(started(), 20);
    t.equal(renderer.waitingSkinCount, 0);

    renderer.createSVGSkinForLater('<svg/>', [1, 1]);
    t.equal(started(), 20, 'later skins are paced again');
    t.end();
});

test('destroying or replacing a waiting skin takes it off the queue', t => {
    const renderer = setup();
    const ids = [0, 1].map(() => renderer.createSVGSkinForLater('<svg/>', [1, 1]));
    renderer.destroySkin(ids[0]);
    t.equal(renderer.waitingSkinCount, 1);
    renderer.updateSVGSkin(ids[1], '<svg/>', [1, 1]);
    t.equal(renderer.waitingSkinCount, 0);
    t.ok(images[1].src);
    runFrame();
    t.equal(started(), 1);
    t.end();
});

test('closing a project at full speed starts no more images', async t => {
    const renderer = setup();
    const ids = [];
    for (let i = 0; i < 20; i++) ids.push(renderer.createSVGSkinForLater('<svg/>', [1, 1]));
    renderer.loadWaitingSkins();
    ids.forEach(id => renderer.destroySkin(id));
    await settle();
    t.equal(started(), 8);
    t.equal(renderer.waitingSkinCount, 0);
    t.end();
});

test('an image that cannot be started does not hold up the rest', async t => {
    const renderer = setup();
    const ids = [0, 1].map(() => renderer.createSVGSkinForLater('<svg/>', [1, 1]));
    renderer._allSkins[ids[0]]._waitingSource = '\ud800';
    t.throws(() => renderer.loadWaitingSkins());
    await settle();
    t.ok(images[1].src);
    t.equal(renderer.waitingSkinCount, 1);
    t.end();
});
