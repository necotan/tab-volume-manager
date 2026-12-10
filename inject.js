// ページと同じ MAIN world で document_start に実行される。ページのスクリプトより先に API をフックするため
(() => {
  // executeScript で再注入されたときに二重にフックしないため
  const INSTALLED = Symbol.for('tab-volume-manager');
  if (window[INSTALLED]) return;
  Object.defineProperty(window, INSTALLED, { value: true });

  // content.js と同じ名前にすること
  const SET_EVENT = 'tab-volume-manager:set';
  const MAX_MULTIPLIER = 4;
  // gain を急に変えるとプチノイズが出るので、この時定数(秒)で追従させる
  const RAMP_SECONDS = 0.03;
  const ACTIVATION_EVENTS = ['pointerdown', 'mousedown', 'keydown', 'touchend'];

  const origConnect = AudioNode.prototype.connect;
  const origDisconnect = AudioNode.prototype.disconnect;
  const origCreateMediaElementSource = AudioContext.prototype.createMediaElementSource;
  const origPlay = HTMLMediaElement.prototype.play;

  let multiplier = 1.0;

  // Web Audio: ページが destination へつなぐ経路を、AudioContext ごとの GainNode 経由に差し替える。
  // ゲーム系サイトは <audio> を使わず AudioBufferSourceNode で直接鳴らすので、要素側のフックだけでは効かない
  const chains = new WeakMap();
  const liveChains = new Set();

  function isRealtimeDestination(node) {
    // OfflineAudioContext はファイル書き出しなどの用途なので音量を変えない
    return node instanceof AudioDestinationNode && !(node.context instanceof OfflineAudioContext);
  }

  function getChain(ctx) {
    let chain = chains.get(ctx);
    if (chain) return chain;

    const gain = ctx.createGain();
    gain.gain.value = multiplier;
    // 100% を超えると音割れするのでリミッターを通す。100% 以下では音を変えないよう経路から外す
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    origConnect.call(limiter, ctx.destination);
    origConnect.call(gain, ctx.destination);

    chain = { ctx, gain, limiter, limited: false };
    chains.set(ctx, chain);
    liveChains.add(chain);
    ctx.addEventListener('statechange', () => {
      if (ctx.state === 'closed') liveChains.delete(chain);
    });
    updateChain(chain);
    return chain;
  }

  function updateChain(chain) {
    const { ctx, gain, limiter } = chain;
    try {
      const param = gain.gain;
      const now = ctx.currentTime;
      param.cancelAndHoldAtTime(now);
      param.setTargetAtTime(multiplier, now, RAMP_SECONDS);

      const shouldLimit = multiplier > 1;
      if (shouldLimit !== chain.limited) {
        origDisconnect.call(gain);
        origConnect.call(gain, shouldLimit ? limiter : ctx.destination);
        chain.limited = shouldLimit;
      }
    } catch (e) {
      // close 済みの AudioContext など。ページの動作には影響しないので無視する
    }
  }

  AudioNode.prototype.connect = function connect(destination, ...rest) {
    if (isRealtimeDestination(destination)) {
      let chain = null;
      try {
        chain = getChain(destination.context);
      } catch (e) {
        // GainNode を作れないときはページ本来の接続にする
      }
      if (chain) {
        origConnect.call(this, chain.gain, ...rest);
        // 本来の connect は接続先を返すので、メソッドチェーンを壊さないよう destination を返す
        return destination;
      }
    }
    return origConnect.call(this, destination, ...rest);
  };

  AudioNode.prototype.disconnect = function disconnect(destination, ...rest) {
    if (isRealtimeDestination(destination)) {
      const chain = chains.get(destination.context);
      if (chain) {
        try {
          return origDisconnect.call(this, chain.gain, ...rest);
        } catch (e) {
          // フック前(再注入時など)に destination へ直接つながれたノードは、本来の接続を外す
        }
      }
    }
    return origDisconnect.apply(this, arguments);
  };

  // メディア要素: サイト自身が Web Audio に流している要素は、上の destination のフックで音量が反映される
  const siteManaged = new WeakSet();
  const attached = new WeakSet();
  const registered = new WeakSet();
  const mediaRefs = new Set();
  const volumeStates = new WeakMap();
  let mediaContext = null;
  let waitingForActivation = false;

  AudioContext.prototype.createMediaElementSource = function createMediaElementSource(element) {
    const source = origCreateMediaElementSource.call(this, element);
    siteManaged.add(element);
    return source;
  };

  function canRouteThroughWebAudio(el) {
    if (el.srcObject) return true;
    const url = el.currentSrc || el.src;
    if (!url) return false;
    if (url.startsWith('blob:') || url.startsWith('data:')) return true;
    try {
      if (new URL(url, location.href).origin === location.origin) return true;
    } catch (e) {
      return false;
    }
    // CORS なしのクロスオリジンのメディアを MediaElementSource に通すと無音になる。
    // crossorigin 属性付きで読み込めていれば CORS を通過している
    return el.crossOrigin !== null && el.readyState > 0;
  }

  function getRunningMediaContext() {
    if (!mediaContext) {
      mediaContext = new AudioContext();
      mediaContext.addEventListener('statechange', applyToAllMedia);
    }
    if (mediaContext.state === 'running') return mediaContext;
    // 起動前の AudioContext に要素をつなぐと、起動するまでその要素が無音になる。
    // 起動は自動再生ポリシーでユーザー操作が必要な場合があるので、running になってからつなぐ
    mediaContext.resume().catch(() => {});
    waitForActivation();
    return null;
  }

  function waitForActivation() {
    if (waitingForActivation) return;
    waitingForActivation = true;
    const onActivate = () => {
      ACTIVATION_EVENTS.forEach((type) => window.removeEventListener(type, onActivate, true));
      waitingForActivation = false;
      if (mediaContext && mediaContext.state !== 'running') mediaContext.resume().catch(() => {});
    };
    // ページ側が stopPropagation しても届くよう、window の capture で受ける
    ACTIVATION_EVENTS.forEach((type) => window.addEventListener(type, onActivate, true));
  }

  function routeMedia(el) {
    const ctx = getRunningMediaContext();
    if (!ctx) {
      scaleVolume(el);
      return;
    }
    try {
      const source = origCreateMediaElementSource.call(ctx, el);
      restoreVolume(el);
      source.connect(ctx.destination);
      attached.add(el);
    } catch (e) {
      // 別の AudioContext に接続済みなどで接続できない要素は、音量を下げる方向だけ対応する
      scaleVolume(el);
    }
  }

  // Web Audio に通せない要素用の代替。element.volume は 1 が上限なので増幅はできない
  function scaleVolume(el) {
    let state = volumeStates.get(el);
    if (!state) {
      state = { base: el.volume, expected: null, active: false };
      volumeStates.set(el, state);
      el.addEventListener('volumechange', () => {
        if (!state.active || el.volume === state.expected) return;
        // サイト自身が音量を変えたときは、その値を基準に倍率をかけ直す
        state.base = el.volume;
        setScaledVolume(el, state);
      });
    }
    state.active = true;
    setScaledVolume(el, state);
  }

  function setScaledVolume(el, state) {
    const volume = Math.min(1, state.base * Math.min(multiplier, 1));
    state.expected = volume;
    el.volume = volume;
  }

  function restoreVolume(el) {
    const state = volumeStates.get(el);
    if (!state || !state.active) return;
    state.active = false;
    state.expected = state.base;
    el.volume = state.base;
  }

  function applyToMedia(el) {
    try {
      if (siteManaged.has(el) || attached.has(el) || multiplier === 1) {
        restoreVolume(el);
      } else if (canRouteThroughWebAudio(el)) {
        // 100% の間は要素に触らない。サイト側が後から createMediaElementSource すると失敗するため
        routeMedia(el);
      } else {
        scaleVolume(el);
      }
    } catch (e) {
      // play() のフック内からも呼ばれるので、例外でページの再生を止めない
    }
  }

  function applyToAllMedia() {
    for (const ref of mediaRefs) {
      const el = ref.deref();
      if (el) applyToMedia(el);
      else mediaRefs.delete(ref);
    }
  }

  function registerMedia(el) {
    if (!registered.has(el)) {
      registered.add(el);
      mediaRefs.add(new WeakRef(el));
      // currentSrc は再生の準備ができるまで決まらないので、その時点で判定し直す
      el.addEventListener('playing', () => applyToMedia(el));
    }
    applyToMedia(el);
  }

  // DOM に追加されない new Audio() も拾うため、DOM の監視ではなく再生時に登録する
  HTMLMediaElement.prototype.play = function play() {
    registerMedia(this);
    return origPlay.apply(this, arguments);
  };

  // autoplay 属性など play() を経由しない再生用。play イベントはバブリングしないので capture で受ける
  document.addEventListener('play', (event) => {
    if (event.target instanceof HTMLMediaElement) registerMedia(event.target);
  }, true);

  document.addEventListener(SET_EVENT, (event) => {
    const value = Number(event.detail);
    if (!Number.isFinite(value)) return;
    multiplier = Math.min(Math.max(value, 0), MAX_MULTIPLIER);
    liveChains.forEach(updateChain);
    applyToAllMedia();
  });
})();
