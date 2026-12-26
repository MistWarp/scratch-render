const test = require('tap').test;

global.window = {};
global.document = {createElement: () => ({getContext: () => ({})})};
global.ImageData = global.ImageData || class {
    constructor (data, width, height) {
        this.data = data;
        this.width = width;
        this.height = height;
    }
};

const RenderWebGL = require('../../src/RenderWebGL');
const Drawable = require('../../src/Drawable');
const TextBubbleSkin = require('../../src/TextBubbleSkin');
const MockSkin = require('../fixtures/MockSkin');

const opaque = (width, height) => {
    const data = new Uint8ClampedArray(width * height * 4);
    data.fill(255);
    return new global.ImageData(data, width, height);
};

const fakeRenderer = () => {
    const renderer = Object.create(RenderWebGL.prototype);
    renderer._allDrawables = [];
    renderer._drawList = [];
    renderer._groupOrdering = [];
    renderer._layerGroups = {};
    renderer.setLayerGroupOrdering(['sprite']);
    return renderer;
};

const changes = (renderer, action) => {
    renderer.dirty = false;
    action();
    return renderer.dirty;
};

test('only changes a viewer could see request a redraw', t => {
    const renderer = fakeRenderer();
    const drawable = new Drawable(1, renderer);

    t.equal(changes(renderer, () => drawable.updatePosition([10.4, -3])), true);
    t.equal(changes(renderer, () => drawable.updatePosition([10.4, -3])), false);
    t.equal(changes(renderer, () => drawable.updatePosition([11, -3])), true);
    t.equal(changes(renderer, () => drawable.updateScale([33.3, 100])), true);
    t.equal(changes(renderer, () => drawable.updateScale([33.3, 100])), false);
    t.equal(changes(renderer, () => drawable.updateEffect('ghost', 0)), false);
    t.equal(changes(renderer, () => drawable.updateEffect('ghost', 50)), true);
    t.equal(changes(renderer, () => drawable.updateEffect('ghost', 50)), false);
    t.equal(changes(renderer, () => drawable.updateEffect('ghost', 0)), true);
    t.equal(changes(renderer, () => drawable.updateEffect('color', 200)), true);

    drawable.setHighQuality(true);
    t.equal(changes(renderer, () => drawable.updatePosition([0.1, 0.2])), true);
    t.equal(changes(renderer, () => drawable.updatePosition([0.1, 0.2])), false);
    t.end();
});

test('layer changes that move nothing do not request a redraw', t => {
    const renderer = fakeRenderer();
    renderer._drawList = [1, 2, 3];
    const order = (id, position, relative) => () => renderer.setDrawableOrder(id, position, 'sprite', relative);

    t.equal(changes(renderer, order(3, Infinity)), false);
    t.equal(changes(renderer, order(1, -Infinity)), false);
    t.equal(changes(renderer, order(2, 0, true)), false);
    t.equal(changes(renderer, order(1, Infinity)), true);
    t.same(renderer._drawList, [2, 3, 1]);

    renderer.useRealLayerIndexes = true;
    t.equal(changes(renderer, order(1, Infinity)), false);
    t.equal(changes(renderer, order(2, Infinity)), true);
    t.end();
});

test('an unchanged text bubble is not rendered again', t => {
    let altered = 0;
    const renderer = {
        customFonts: {},
        skinWasAltered: () => altered++,
        createTextWrapper: () => null
    };
    const skin = new TextBubbleSkin(1, renderer);
    const set = (type, text, pointsLeft) => {
        altered = 0;
        skin._textureDirty = false;
        skin.setTextBubble(type, text, pointsLeft);
        return skin._textureDirty && altered === 1;
    };

    t.equal(set('say', 'hi', false), true);
    t.equal(set('say', 'hi', false), false);
    t.equal(set('think', 'hi', false), true);
    t.equal(set('think', 'hi', true), true);
    t.equal(set('think', 'bye', true), true);
    skin._style.bubbleFill = 'red';
    t.equal(set('think', 'bye', true), true);
    renderer.customFonts = {};
    t.equal(set('think', 'bye', true), true);
    skin._renderTextBubble = () => {};
    t.equal(set('think', 'bye', true), true);
    t.end();
});

test('convex hulls are shared until the pixels or shape effects change', t => {
    const renderer = fakeRenderer();
    renderer.skinWasAltered = () => {};
    const skin = new MockSkin(1, renderer);
    skin.size = [12, 8];
    skin._silhouette.update(opaque(12, 8));
    const drawables = [1, 2].map(id => {
        const drawable = new Drawable(id, renderer);
        renderer._allDrawables[id] = drawable;
        drawable.skin = skin;
        return drawable;
    });

    const first = renderer._getConvexHullPointsForDrawable(1);
    t.equal(renderer._getConvexHullPointsForDrawable(2), first);

    drawables[0].updateEffect('color', 40);
    t.equal(renderer._getConvexHullPointsForDrawable(1), first);

    drawables[0].updateEffect('whirl', 90);
    t.not(renderer._getConvexHullPointsForDrawable(1), first);
    t.equal(renderer._getConvexHullPointsForDrawable(2), first);

    const smaller = opaque(12, 8);
    smaller.data.fill(0, 0, 12 * 4 * 4);
    skin._silhouette.update(smaller);
    const second = renderer._getConvexHullPointsForDrawable(2);
    t.not(second, first);
    t.equal(Math.min(...second.map(point => point[1])), 4);
    t.end();
});
