const test = require('tap').test;
const SkinResidency = require('../../src/SkinResidency');

const fakeSkin = (residency, name, released, onScreen = false) => {
    const skin = {
        residentTextureBytes: 0,
        residentPixelBytes: 0,
        textureUsedAt: 0,
        pixelsUsedAt: 0,
        isOnScreen: () => onScreen,
        canReleaseTexture: () => true,
        canReleasePixels: () => true,
        releaseTexture () {
            released.push(`${name} texture`);
            residency.setTextureBytes(this, 0);
        },
        releasePixels () {
            released.push(`${name} pixels`);
            residency.setPixelBytes(this, 0);
        }
    };
    residency.add(skin);
    return skin;
};

const makeResidency = () => Object.assign(new SkinResidency(), {
    textureBudget: 100,
    pixelBudget: 100,
    idleMilliseconds: 1000,
    sweepInterval: 0
});

test('nothing is released while the project fits its budget', t => {
    const residency = makeResidency();
    const released = [];
    residency.setTextureBytes(fakeSkin(residency, 'a', released), 100);
    residency.onFrame(1e6);
    t.same(released, []);
    t.end();
});

test('the least recently used textures go first, and only until the budget is met', t => {
    const residency = makeResidency();
    const released = [];
    const [a, b, c] = ['a', 'b', 'c'].map(name => fakeSkin(residency, name, released));
    for (const [skin, time] of [[b, 1], [a, 2], [c, 3]]) {
        residency.now = time;
        residency.setTextureBytes(skin, 60);
    }
    residency.onFrame(5000);
    t.same(released, ['b texture', 'a texture']);
    t.equal(residency.textureBytes, 60);
    t.end();
});

test('recently used and on screen textures are kept even over budget', t => {
    const residency = makeResidency();
    const released = [];
    residency.setTextureBytes(fakeSkin(residency, 'visible', released, true), 500);
    const recent = fakeSkin(residency, 'recent', released);
    residency.setTextureBytes(recent, 500);
    recent.textureUsedAt = 4500;
    residency.onFrame(5000);
    t.same(released, []);
    t.end();
});

test('pixels of an on screen skin can be released because they are rebuilt synchronously', t => {
    const residency = makeResidency();
    const released = [];
    residency.setPixelBytes(fakeSkin(residency, 'visible', released, true), 500);
    residency.onFrame(5000);
    t.same(released, ['visible pixels']);
    t.equal(residency.pixelBytes, 0);
    t.end();
});

test('a removed skin no longer counts', t => {
    const residency = makeResidency();
    const skin = fakeSkin(residency, 'a', []);
    residency.setTextureBytes(skin, 70);
    residency.setPixelBytes(skin, 30);
    residency.remove(skin);
    t.equal(residency.textureBytes, 0);
    t.equal(residency.pixelBytes, 0);
    t.end();
});
