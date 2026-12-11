import { ref } from "vue";

/** 全局单例播放器：仅在点击时创建 Audio（preload=none），切换会话时 stop() */
const playingSrc = ref<string | null>(null);
let audio: HTMLAudioElement | null = null;
let currentSrc: string | null = null;

function stop() {
  if (audio) {
    audio.pause();
    audio.src = "";
    audio = null;
  }
  currentSrc = null;
  playingSrc.value = null;
}

export function useVoice() {
  function toggle(src: string) {
    if (currentSrc === src && audio) {
      if (audio.paused) {
        audio.play().catch(() => {});
        playingSrc.value = src;
      } else {
        audio.pause();
        playingSrc.value = null;
      }
      return;
    }
    stop();
    const el = new Audio(src);
    el.preload = "none";
    audio = el;
    currentSrc = src;
    playingSrc.value = src;
    const done = () => {
      if (currentSrc === src) {
        playingSrc.value = null;
      }
    };
    el.addEventListener("ended", done);
    el.addEventListener("error", done);
    el.play().catch(done);
  }

  return { playingSrc, toggle, stop };
}
