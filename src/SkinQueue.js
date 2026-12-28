const FULL_SPEED_LOADS = 8;

class SkinQueue {
    constructor () {
        this._waiting = new Set();
        this._loading = new Set();
        this._fullSpeed = false;
        this._scheduled = false;
    }

    get size () {
        return this._waiting.size + this._loading.size;
    }

    add (skin) {
        this._waiting.add(skin);
        this._continue();
    }

    load (skin) {
        this._waiting.delete(skin);
        this._loading.add(skin);
        skin.startLoading();
    }

    delete (skin) {
        const wasWaiting = this._waiting.delete(skin);
        const wasLoading = this._loading.delete(skin);
        if (!wasWaiting && !wasLoading) return;
        if (this.size === 0) this._fullSpeed = false;
        if (wasLoading) Promise.resolve().then(() => this._continue());
    }

    loadAtFullSpeed () {
        if (this.size === 0) return;
        this._fullSpeed = true;
        this._continue();
    }

    _continue () {
        if (this._fullSpeed) {
            while (this._waiting.size > 0 && this._loading.size < FULL_SPEED_LOADS) this._loadNext();
            return;
        }
        if (this._scheduled || this._loading.size > 0 || this._waiting.size === 0) return;
        this._scheduled = true;
        requestAnimationFrame(() => {
            this._scheduled = false;
            if (this._loading.size === 0 && this._waiting.size > 0) this._loadNext();
        });
    }

    _loadNext () {
        const [skin] = this._waiting;
        this.load(skin);
    }
}

module.exports = SkinQueue;
