// Lecteur YouTube intégré : lecture, position, vitesse et boucle A–B.

let apiReady = null;
function loadApi() {
  if (apiReady) return apiReady;
  apiReady = new Promise((resolve) => {
    if (window.YT && window.YT.Player) return resolve();
    window.onYouTubeIframeAPIReady = resolve;
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(s);
  });
  return apiReady;
}

/** Extrait l'identifiant d'une vidéo depuis un lien YouTube (watch, youtu.be, shorts, embed) ou l'identifiant seul. */
export function parseVideoId(text) {
  const s = (text || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

/** Un lien de playlist (sans vidéo précise) : son identifiant, sinon null. */
export function parsePlaylistId(text) {
  const s = (text || '').trim();
  if (parseVideoId(s)) return null;
  const m = s.match(/[?&]list=([\w-]{10,64})/);
  return m ? m[1] : null;
}

export class Player {
  constructor(el, videoId, { onState, onError, onTitle } = {}) {
    this.loop = { a: null, b: null, on: false };
    this.ready = false;
    loadApi().then(() => {
      this.yt = new YT.Player(el, {
        videoId,
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: () => {
            this.ready = true;
            const d = this.yt.getVideoData && this.yt.getVideoData();
            if (d && d.title && onTitle) onTitle(d.title);
            onState && onState();
          },
          onStateChange: () => onState && onState(),
          onError: (e) => onError && onError(e.data),
        },
      });
    });
    this.timer = setInterval(() => {
      if (!this.ready) return;
      const { a, b, on } = this.loop;
      if (on && a !== null && b !== null && b > a && this.time() >= b) this.seek(a);
    }, 100);
  }
  time() { return this.ready ? this.yt.getCurrentTime() : 0; }
  duration() { return this.ready ? this.yt.getDuration() : 0; }
  playing() { return this.ready && this.yt.getPlayerState() === 1; }
  toggle() { if (!this.ready) return; this.playing() ? this.yt.pauseVideo() : this.yt.playVideo(); }
  play() { this.ready && this.yt.playVideo(); }
  seek(t) { this.ready && this.yt.seekTo(Math.max(0, t), true); }
  rate(r) { if (!this.ready) return 1; if (r) this.yt.setPlaybackRate(r); return this.yt.getPlaybackRate(); }
  destroy() { clearInterval(this.timer); try { this.yt && this.yt.destroy(); } catch (e) { /* déjà détruit */ } }
}
