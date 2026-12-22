class RasterCanvas {
    constructor ({reuse, contextOptions}) {
        this._reuse = reuse;
        this._contextOptions = contextOptions;
        this._canvas = null;
        this._context = null;
        this._owner = null;
        this._scale = 0;
    }

    draw (owner, image, width, height, scale) {
        if (this._owner === owner && this._scale === scale) return this._canvas;
        if (this._canvas === null || !this._reuse) {
            this._canvas = document.createElement('canvas');
            this._context = this._canvas.getContext('2d', this._contextOptions);
        }
        this._owner = null;
        this._canvas.width = width * scale;
        this._canvas.height = height * scale;
        if (this._canvas.width <= 0 || this._canvas.height <= 0) return null;
        this._context.setTransform(scale, 0, 0, scale, 0, 0);
        this._context.drawImage(image, 0, 0);
        this._owner = owner;
        this._scale = scale;
        return this._canvas;
    }

    readPixels () {
        return this._context.getImageData(0, 0, this._canvas.width, this._canvas.height);
    }

    forget (owner) {
        if (this._owner === owner) this._owner = null;
    }
}

module.exports = RasterCanvas;
