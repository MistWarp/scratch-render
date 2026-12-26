const MEBIBYTE = 1024 * 1024;

class SkinResidency {
    constructor () {
        this.textureBudget = 128 * MEBIBYTE;
        this.pixelBudget = 64 * MEBIBYTE;
        this.idleMilliseconds = 5000;
        this.sweepInterval = 500;
        this.releaseVectorPixels = false;
        this.now = 0;
        this.textureBytes = 0;
        this.pixelBytes = 0;
        this.textureMisses = 0;
        this.pixelMisses = 0;
        this._lastSweep = 0;
        this._skins = new Set();
    }

    add (skin) {
        this._skins.add(skin);
    }

    remove (skin) {
        this.setTextureBytes(skin, 0);
        this.setPixelBytes(skin, 0);
        this._skins.delete(skin);
    }

    setTextureBytes (skin, bytes) {
        this.textureBytes += bytes - skin.residentTextureBytes;
        skin.residentTextureBytes = bytes;
        skin.textureUsedAt = this.now;
    }

    setPixelBytes (skin, bytes) {
        this.pixelBytes += bytes - skin.residentPixelBytes;
        skin.residentPixelBytes = bytes;
        skin.pixelsUsedAt = this.now;
    }

    onFrame (now) {
        this.now = now;
        if (now - this._lastSweep < this.sweepInterval) return;
        this._lastSweep = now;
        if (this.textureBytes > this.textureBudget) this._evictTextures();
        if (this.pixelBytes > this.pixelBudget) this._evictPixels();
    }

    _evictTextures () {
        const idleSince = this.now - this.idleMilliseconds;
        const idle = Array.from(this._skins)
            .filter(skin => skin.residentTextureBytes > 0 && skin.textureUsedAt < idleSince &&
                skin.canReleaseTexture() && !skin.isOnScreen())
            .sort((a, b) => a.textureUsedAt - b.textureUsedAt);
        for (const skin of idle) {
            if (this.textureBytes <= this.textureBudget) return;
            skin.releaseTexture();
        }
    }

    _evictPixels () {
        const idleSince = this.now - this.idleMilliseconds;
        const idle = Array.from(this._skins)
            .filter(skin => skin.residentPixelBytes > 0 && skin.pixelsUsedAt < idleSince && skin.canReleasePixels())
            .sort((a, b) => a.pixelsUsedAt - b.pixelsUsedAt);
        for (const skin of idle) {
            if (this.pixelBytes <= this.pixelBudget) return;
            skin.releasePixels();
        }
    }
}

module.exports = SkinResidency;
