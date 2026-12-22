const twgl = require('twgl.js');

const Skin = require('./Skin');

class BitmapSkin extends Skin {
    /**
     * Create a new Bitmap Skin.
     * @extends Skin
     * @param {!int} id - The ID for this Skin.
     * @param {!RenderWebGL} renderer - The renderer which will use this skin.
     */
    constructor (id, renderer) {
        super(id, renderer);

        /** @type {!int} */
        this._costumeResolution = 1;

        /** @type {Array<int>} */
        this._textureSize = [0, 0];

        this._encodedImage = null;
        this._decodedImage = null;
        renderer.residency.add(this);
    }

    canReleaseTexture () {
        return this._encodedImage !== null;
    }

    canReleasePixels () {
        return this._encodedImage !== null;
    }

    releaseTexture () {
        this._renderer.gl.deleteTexture(this._texture);
        this._texture = null;
        this._renderer.residency.setTextureBytes(this, 0);
    }

    releasePixels () {
        this._silhouette.release(this._textureSize[0], this._textureSize[1]);
        this._renderer.residency.setPixelBytes(this, 0);
    }

    needsDecode () {
        return this._encodedImage !== null && this._texture === null && this._decodedImage === null;
    }

    offerDecodedImage (decodedImage) {
        if (this.needsDecode()) {
            this._decodedImage = decodedImage;
        } else {
            decodedImage.close();
        }
    }

    isMetricsReady () {
        return this._encodedImage !== null || super.isMetricsReady();
    }

    updateSilhouette () {
        const silhouette = this._silhouette;
        if (this._encodedImage !== null && silhouette._colorData === null) {
            const residency = this._renderer.residency;
            residency.pixelMisses++;
            this._drawEncodedImage();
            silhouette.update(this._renderer.bitmapCanvas.readPixels());
            residency.setPixelBytes(this, this._textureSize[0] * this._textureSize[1] * 4);
            return;
        }
        this.pixelsUsedAt = this._renderer.residency.now;
        silhouette.unlazy();
    }

    _setEncodedImage (image) {
        const residency = this._renderer.residency;
        if (this._texture) this.releaseTexture();
        this._renderer.bitmapCanvas.forget(this);
        this._discardDecodedImage();
        this._encodedImage = image;
        this._silhouette.release(image.naturalWidth, image.naturalHeight);
        residency.setPixelBytes(this, 0);
    }

    _discardDecodedImage () {
        if (this._decodedImage) this._decodedImage.close();
        this._decodedImage = null;
    }

    _drawEncodedImage () {
        const image = this._encodedImage;
        return this._renderer.bitmapCanvas.draw(this, image, image.naturalWidth, image.naturalHeight, 1);
    }

    _uploadEncodedImage () {
        const gl = this._renderer.gl;
        const residency = this._renderer.residency;
        if (this._decodedImage === null) residency.textureMisses++;
        this._texture = twgl.createTexture(gl, {auto: false, wrap: gl.CLAMP_TO_EDGE});
        this._uploadTexture(this._decodedImage || this._drawEncodedImage());
        this._discardDecodedImage();
        residency.setTextureBytes(this, this._textureSize[0] * this._textureSize[1] * 4);
    }

    /**
     * Dispose of this object. Do not use it after calling this method.
     */
    dispose () {
        if (this._texture) {
            this._renderer.gl.deleteTexture(this._texture);
            this._texture = null;
        }
        this._discardDecodedImage();
        this._encodedImage = null;
        this._renderer.bitmapCanvas.forget(this);
        this._renderer.residency.remove(this);
        super.dispose();
    }

    /**
     * The bitmap itself is not kept, so after a context loss this skin is empty until it is set again.
     */
    onContextRestored () {
        this._texture = null;
        this._renderer.residency.setTextureBytes(this, 0);
        super.onContextRestored();
    }

    /**
     * @return {Array<number>} the "native" size, in texels, of this skin.
     */
    get size () {
        return [this._textureSize[0] / this._costumeResolution, this._textureSize[1] / this._costumeResolution];
    }

    /**
     * @param {Array<number>} scale - The scaling factors to be used.
     * @return {WebGLTexture} The GL texture representation of this skin when drawing at the given scale.
     */
    // eslint-disable-next-line no-unused-vars
    getTexture (scale) {
        if (this._encodedImage !== null && this._texture === null) this._uploadEncodedImage();
        this.textureUsedAt = this._renderer.residency.now;
        return this._texture || super.getTexture();
    }

    /**
     * Set the contents of this skin to a snapshot of the provided bitmap data.
     * @param {ImageData|HTMLImageElement|HTMLCanvasElement|HTMLVideoElement} bitmapData - new contents for this skin.
     * @param {int} [costumeResolution=1] - The resolution to use for this bitmap.
     * @param {Array<number>} [rotationCenter] - Optional rotation center for the bitmap. If not supplied, it will be
     * calculated from the bounding box
     * @fires Skin.event:WasAltered
     */
    setBitmap (bitmapData, costumeResolution, rotationCenter) {
        if (!bitmapData.width || !bitmapData.height) {
            super.setEmptyImageData();
            return;
        }
        if (bitmapData instanceof HTMLImageElement && bitmapData.reusable === false) {
            this._setEncodedImage(bitmapData);
            this._finishSettingBitmap(bitmapData, costumeResolution, rotationCenter);
            return;
        }
        if (this._encodedImage !== null) {
            this._encodedImage = null;
            this._discardDecodedImage();
            this._renderer.residency.setTextureBytes(this, 0);
            this._renderer.residency.setPixelBytes(this, 0);
        }

        const gl = this._renderer.gl;

        // TW: We want to use <canvas> as-is because reading ImageData wastes memory.
        // However, vanilla LLK/scratch-vm will reuse any canvas that we get here for other costumes,
        // which will cause bugs when Silhouette lazily reads the canvas data.
        // TurboWarp/scratch-vm does not reuse canvases and will set canvas.reusable = false.
        let textureData = bitmapData;
        if (bitmapData instanceof HTMLCanvasElement && bitmapData.reusable !== false) {
            const context = bitmapData.getContext('2d');
            textureData = context.getImageData(0, 0, bitmapData.width, bitmapData.height);
        }

        if (this._texture === null) {
            const textureOptions = {
                auto: false,
                wrap: gl.CLAMP_TO_EDGE
            };

            this._texture = twgl.createTexture(gl, textureOptions);
        }

        this._setTexture(textureData);

        // Do these last in case any of the above throws an exception
        this._finishSettingBitmap(bitmapData, costumeResolution, rotationCenter);
    }

    _finishSettingBitmap (bitmapData, costumeResolution, rotationCenter) {
        this._costumeResolution = costumeResolution || 2;
        this._textureSize = BitmapSkin._getBitmapSize(bitmapData);

        if (typeof rotationCenter === 'undefined') rotationCenter = this.calculateRotationCenter();
        this._rotationCenter[0] = rotationCenter[0];
        this._rotationCenter[1] = rotationCenter[1];

        this.emitWasAltered();
    }

    /**
     * @param {ImageData|HTMLImageElement|HTMLCanvasElement|HTMLVideoElement} bitmapData - bitmap data to inspect.
     * @returns {Array<int>} the width and height of the bitmap data, in pixels.
     * @private
     */
    static _getBitmapSize (bitmapData) {
        if (bitmapData instanceof HTMLImageElement) {
            return [bitmapData.naturalWidth || bitmapData.width, bitmapData.naturalHeight || bitmapData.height];
        }

        if (bitmapData instanceof HTMLVideoElement) {
            return [bitmapData.videoWidth || bitmapData.width, bitmapData.videoHeight || bitmapData.height];
        }

        // ImageData or HTMLCanvasElement
        return [bitmapData.width, bitmapData.height];
    }

}

module.exports = BitmapSkin;
